import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { isAddress } from '@solana/addresses'
import { check, checkArtifact, requireFree, sha256 } from './proof.ts'
import { checkDraft, server, leaseId } from './mcp.ts'
import { devnet, parseSol } from './rpc.ts'
import { Trace, reason } from './trace.ts'
import { report, type Results } from './report.ts'

const [mode, ...args] = process.argv.slice(2)
const fresh = mode === 'reproduce'
if (!(fresh && !args.length || mode === 'verify' && (!args.length ||
    args.length === 2 && isAddress(args[0]) && leaseId.safeParse(args[1]).success))) {
  console.error('Use npm run verify [-- PROGRAM_ID LEASE_ID] or npm run reproduce')
  process.exit(2)
}

const benchmark = ['ADQY8TAsQJVjibiRkN47wF8GTEi2x7PfdyAC3PXnKAHL', 'drf_350183cb438c0403']
const compiler = '0.2.0'
const trace = new Trace()
const dir = 'runs/' + trace.startedUtc.replaceAll(':', '-') + '-' + mode
mkdirSync(dir, {recursive:true})
const rattle = server('rattle', trace)
const draft = server('draft', trace)
const rpc = devnet(trace)
const result: Results = {rpcVerified:null, rattleVerified:null, draftVerified:null}
if (!fresh) [result.programId, result.leaseId] = args.length ? args : benchmark

async function run() {
  await trace.stage('Rattle MCP initialization and discovery', rattle.connect)
  await trace.stage('Draft MCP initialization and discovery', draft.connect)
  const source = await trace.stage('AMM source retrieval', async () => {
    const example = await rattle.call('get_example', {name:'amm'})
    const source = example.files[example.root]
    check(source === readFileSync('evidence/upstream/amm.rt', 'utf8'), 'Source differs from pinned upstream')
    result.sourceSha256 = sha256(source)
    writeFileSync(dir + '/amm.rt', source)
    return source
  })
  const binary = await trace.stage('Remote compilation', async () => {
    const build = await rattle.call('compile_rattle', {source, compiler, include_binary:true})
    const binary = Buffer.from(build.so_base64, 'base64')
    checkArtifact(binary, build.program)
    result.compiler = build.compiler
    result.binaryBytes = binary.length
    result.binarySha256 = sha256(binary)
    check(build.compiler === compiler, 'Unexpected compiler release')
    writeFileSync(dir + '/amm.so', binary)
    return binary
  })
  result.rpc = await trace.stage('Devnet genesis', rpc.genesis)
  const service = await trace.stage('Draft preflight', async () => {
    const info = await draft.call('draft_info', {})
    check(info.network === 'solana-devnet' && draft.supports('draft_status'), 'Draft devnet status unavailable')
    check(draft.supports('draft_verify'), 'Draft verification unavailable')
    check(rattle.supports('verify_program'), 'Rattle verification unavailable')
    if (fresh) {
      requireFree(info, binary.length)
      check(draft.supports('draft_upload'), 'Draft upload unavailable')
      check(binary.equals(readFileSync('evidence/original/amm.so')), 'Compiler drift, refusing to reserve')
    }
    return info
  })

  if (fresh) {
    const lease = await trace.stage('Reservation', async () => {
      const lease = await draft.call('draft_reserve', {max_bytes:binary.length})
      result.leaseId = lease.id
      result.programId = lease.program_id
      result.expiresUtc = lease.expires_at
      check(lease.status === 'ready' && lease.max_bytes === binary.length, 'Unexpected reservation')
      return lease
    })
    console.log('Reserved', lease.program_id, lease.id)
    await trace.stage('Upload', async () => {
      const queued = await draft.call('draft_upload', {
        id:lease.id, lease_secret:lease.lease_secret, so_base64:binary.toString('base64'),
        expected_sha256:result.binarySha256
      })
      check(queued.id === lease.id && queued.program_id === lease.program_id, 'Upload target mismatch')
    })
  }

  const id = result.programId!
  const status = await trace.stage(fresh ? 'Deployment confirmation' : 'Existing lease status', async () => {
    const deadline = performance.now() + 150_000
    while (true) {
      if (fresh) await sleep(2000)
      const state = await draft.call('draft_status', {id:result.leaseId})
      check(state.program_id === id && state.id === result.leaseId, 'Draft program or lease mismatch')
      result.expiresUtc = state.expires_at
      if (state.status === 'deployed') {
        check(state.binary_sha256 === result.binarySha256 && state.binary_bytes === binary.length, 'Draft digest mismatch')
        check(state.last_deploy_kind === 'deploy' && state.last_deploy_tx && state.rent_fronted_sol, 'Expected an initial deployment')
        result.draftRentSol = state.rent_fronted_sol
        return state
      }
      check(fresh && ['deploying','ready','reserved'].includes(state.status), 'Deployment missing, expired or ' + state.status)
      check(performance.now() < deadline, 'Draft confirmation timed out')
    }
  })

  result.rpcVerified = false
  result.chain = await trace.stage('Finalized RPC verification', () => rpc.verify(id, binary, fresh))
  const chain = result.chain
  result.rpcVerified = true
  await trace.stage('Rattle MCP source verification', async () => {
    result.rattleVerified = false
    const v = await rattle.call('verify_program', {source, address:id, cluster:'devnet', compiler})
    result.rattleVerification = v
    check(v.verified && v.address === id && v.matched_compiler === compiler &&
      v.upgrade_authority === chain.upgradeAuthority && v.deployed?.last_deployed_slot === chain.slot &&
      v.deployed.account_bytes === chain.bytes + chain.paddingBytes,
      'Rattle could not corroborate this deployment')
    result.rattleVerified = true
  })
  await trace.stage('Draft MCP deployment verification', async () => {
    result.draftVerified = false
    const v = await draft.call('draft_verify', {id:status.id})
    result.draftVerification = v
    checkDraft(v, id, chain)
    result.draftVerified = true
  })
  const deploy = await trace.stage('Deployment transaction and funding', async () => {
    const deploy = await rpc.deploy(status.last_deploy_tx!, id, chain)
    result.deploy = deploy
    check(service.pool.wallet === deploy.payer && chain.upgradeAuthority === deploy.payer, 'Draft authority or payer mismatch')
    check(parseSol(status.rent_fronted_sol!) === BigInt(deploy.fundedLamports), 'Draft rent differs from funding')
    return deploy
  })
  result.rentEstimateLamports = await trace.stage('Current rent estimate', () => rpc.rent(chain.programDataBytes))
  result.feesLamports = await trace.stage('Buffer writes and fees', () => rpc.fees(deploy, binary))
}

try {
  await run()
} catch (e) {
  result.error = reason(e)
  console.error(trace.stages.at(-1)?.name, result.error)
  process.exitCode = 1
} finally {
  await Promise.allSettled([draft.close(), rattle.close()])
  report(dir, mode, trace, result)
}
