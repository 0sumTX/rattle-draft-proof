import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import { account, check, checkAccounts, DEVNET, LOADER, programDataAddress } from './proof.ts'
import { signature } from './mcp.ts'
import type { Trace } from './trace.ts'

const endpoint = 'https://api.devnet.solana.com'
const finalized = {commitment: 'finalized'}
const lamports = z.int().nonnegative()
const snapshot = z.object({
  context: z.object({slot: z.int()}),
  value: z.tuple([account.nullable(), account.nullable()])
})
const transaction = z.object({
  slot: z.int(), blockTime: z.int().nullable(),
  transaction: z.object({
    signatures: z.array(signature),
    message: z.object({
      accountKeys: z.array(z.object({pubkey: z.string(), signer: z.boolean()})),
      instructions: z.array(z.object({
        programId: z.string(),
        parsed: z.object({type: z.string(), info: z.record(z.string(), z.unknown())}).optional()
      }))
    })
  }),
  meta: z.object({err: z.null(), fee: lamports, preBalances: z.array(lamports), postBalances: z.array(lamports)})
})
type Transaction = z.infer<typeof transaction>

export function parseSol(sol: string) {
  check(/^\d+\.\d{1,9}$/.test(sol), 'Invalid rent precision')
  const [whole, fraction] = sol.split('.')
  return BigInt(whole + fraction.padEnd(9, '0'))
}

export function checkDeploy(tx: Transaction, sig: string, id: string, chain: {
  programData: string, slot: number, upgradeAuthority: string | null, programDataBytes: number
}) {
  const {message, signatures} = tx.transaction
  const {meta, slot, blockTime} = tx
  check(signatures[0] === sig && slot === chain.slot && meta.err === null, 'Wrong deployment transaction')
  const ix = message.instructions.find(i => i.programId === LOADER && i.parsed?.type === 'deployWithMaxDataLen')
  const fields = ix?.parsed?.info
  const payer = message.accountKeys[0]
  check(fields && fields.programAccount === id && fields.programDataAccount === chain.programData &&
    fields.maxDataLen === chain.programDataBytes - 45 && fields.authority === chain.upgradeAuthority &&
    payer.signer && payer.pubkey === fields.payerAccount && typeof fields.bufferAccount === 'string',
    'Loader deployment instruction mismatch')
  function funded(key: string) {
    const index = message.accountKeys.findIndex(k => k.pubkey === key)
    check(index >= 0 && meta.preBalances[index] === 0 && meta.postBalances[index] > 0, 'Missing account funding')
    return meta.postBalances[index]
  }
  const program = funded(id)
  const data = funded(chain.programData)
  return {
    signature: sig, slot, blockTimeUtc: blockTime === null ? null : new Date(blockTime * 1000).toISOString(),
    payer: payer.pubkey, buffer: fields.bufferAccount, deployFeeLamports: meta.fee,
    programLamports: program, programDataLamports: data, fundedLamports: program + data
  }
}

export function devnet(trace: Trace) {
  async function rpc<T>(method: string, params: unknown[], schema: z.ZodType<T>): Promise<T> {
    const id = trace.rpc.length + 1
    return trace.measure(trace.rpc, method, async () => {
      const res = await fetch(endpoint, {
        method: 'POST', headers: {'content-type':'application/json'}, redirect: 'error',
        signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({jsonrpc: '2.0', id, method, params})
      })
      check(res.ok, 'Devnet RPC HTTP ' + res.status)
      const body = await res.json()
      check(body.id === id && body.jsonrpc === '2.0' && !body.error, 'Devnet RPC failure')
      return schema.parse(body.result)
    }, {id, params})
  }
  const getTx = (sig: string) => rpc('getTransaction', [sig, {
    ...finalized, encoding: 'jsonParsed', maxSupportedTransactionVersion: 0
  }], transaction.nullable())

  return {
    async genesis() {
      check(await rpc('getGenesisHash', [], z.string()) === DEVNET, 'Wrong cluster')
      return {endpoint, genesis: DEVNET, ...finalized}
    },

    async verify(id: string, binary: Buffer, fresh: boolean) {
      const pda = await programDataAddress(id)
      const deadline = performance.now() + 90_000
      while (true) {
        const {value, context} = await rpc('getMultipleAccounts', [
          [id, pda], {...finalized, encoding:'base64'}
        ], snapshot)
        if (!fresh || value.every(Boolean) || performance.now() >= deadline) {
          const verified = await checkAccounts(id, value, binary)
          check(verified.slot <= context.slot, 'Invalid finalized context')
          return {finalizedContextSlot: context.slot, ...verified}
        }
        await sleep(2000)
      }
    },

    async deploy(sig: string, id: string, chain: Awaited<ReturnType<typeof checkAccounts>>) {
      const tx = await getTx(sig)
      check(tx, 'Finalized deployment transaction unavailable')
      return checkDeploy(tx, sig, id, chain)
    },

    async fees(deploy: ReturnType<typeof checkDeploy>, binary: Buffer) {
      const history = await rpc('getSignaturesForAddress', [deploy.buffer, {...finalized, limit: 25}],
        z.array(z.object({ signature, slot:z.int(), err:z.null(), confirmationStatus:z.literal('finalized') })))
      check(history.length < 25 && history[0]?.signature === deploy.signature &&
        new Set(history.map(row => row.signature)).size === history.length, 'Incomplete or reused buffer history')
      let setup = 0, writes = 0
      const covered = Buffer.alloc(binary.length)
      for (const row of history.slice(1).reverse()) {
        const tx = await getTx(row.signature)
        check(tx && tx.transaction.signatures[0] === row.signature && tx.slot === row.slot &&
          tx.slot <= deploy.slot && tx.transaction.message.accountKeys[0].pubkey === deploy.payer,
          'Buffer transaction mismatch')
        const ix = tx.transaction.message.instructions.find(i => i.programId === LOADER)?.parsed
        check(ix && ix.info.account === deploy.buffer && ix.info.authority === deploy.payer, 'Wrong buffer')
        if (ix.type === 'initializeBuffer') {
          check(!setup, 'Reused buffer')
          setup = tx.meta.fee
        } else {
          check(setup && ix.type === 'write', 'Unexpected buffer operation')
          const offset = z.int().nonnegative().parse(ix.info.offset)
          const bytes = Buffer.from(z.base64().parse(ix.info.bytes), 'base64')
          check(bytes.equals(binary.subarray(offset, offset + bytes.length)), 'Buffer write mismatch')
          covered.fill(1, offset, offset + bytes.length)
          writes += tx.meta.fee
        }
      }
      check(covered.every(Boolean), 'Missing buffer writes')
      return {transactions: history.length, setup, writes, deploy: deploy.deployFeeLamports,
        total: setup + writes + deploy.deployFeeLamports}
    },

    async rent(bytes: number) {
      const minimum = (space: number) => rpc('getMinimumBalanceForRentExemption', [space, finalized], lamports)
      const program = await minimum(36)
      const programData = await minimum(bytes)
      return {program, programData, total: program + programData}
    }
  }
}
