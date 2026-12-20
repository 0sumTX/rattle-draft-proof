import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { isAddress } from '@solana/addresses'
import { z } from 'zod'
import { check, Failure, info } from './proof.ts'
import type { Trace } from './trace.ts'

const endpoints = { rattle: 'https://www.rattlesolana.xyz/mcp', draft: 'https://0tx.io/mcp' }
const hash = z.string().regex(/^[a-f0-9]{64}$/)
const pubkey = z.string().refine(isAddress)
export const leaseId = z.string().regex(/^drf_[0-9a-f]{16}$/)
export const signature = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{87,88}$/)
const lease = z.object({
  network: z.literal('solana-devnet'), id: leaseId, program_id: pubkey, expires_at: z.iso.datetime(),
  status: z.enum(['reserved','ready','deploying','deployed','closing','closed','failed']),
  max_bytes: z.int()
})
const status = lease.extend({
  binary_bytes: z.int().nullable(), binary_sha256: hash.nullable(), bytes_written: z.int().nullable(),
  rent_fronted_sol: z.string().regex(/^\d+\.\d{1,9}$/).nullable(),
  last_deploy_tx: signature.nullable(), last_deploy_kind: z.enum(['deploy','upgrade','none']).nullable(),
  uploads: z.int()
})
const schemas = {
  get_example: z.object({
    name: z.literal('amm'), root: z.literal('examples/amm.rt'), compiler: z.string(),
    files: z.object({ 'examples/amm.rt': z.string() })
  }),
  compile_rattle: z.object({
    ok: z.literal(true), compiler: z.string(), so_base64: z.base64(),
    program: z.object({bytes: z.int(), sha256: hash})
  }),
  verify_program: z.object({
    address: pubkey, cluster: z.literal('devnet'), verified: z.boolean(),
    matched_compiler: z.string().nullish(), upgrade_authority: pubkey.nullish(),
    deployed: z.object({account_bytes: z.int(), last_deployed_slot: z.int()}).optional()
  }),
  draft_info: info,
  draft_reserve: lease.extend({lease_secret: z.string().regex(/^drfs_[\w-]+$/)}),
  draft_upload: lease,
  draft_status: status,
  draft_verify: z.object({
    program_id: pubkey, program_data_address: pubkey,
    verified: z.boolean(), verified_at: z.iso.datetime(),
    status: z.enum(['verified','mismatch','not_deployed','not_found_onchain','invalid_program_data','rpc_error']),
    commitment: z.enum(['confirmed','finalized']).nullable(),
    expected_sha256: hash.nullable(), onchain_sha256: hash.nullable(),
    expected_bytes: z.int().nonnegative().nullable(), onchain_bytes: z.int().nonnegative().nullable(),
    trailing_zero_ok: z.boolean().nullable(), last_deployed_slot: z.int().nullable(),
    upgrade_authority: pubkey.nullable()
  })
}

type Tool = keyof typeof schemas
export type ToolResult<T extends Tool> = z.output<(typeof schemas)[T]>

export function checkDraft(v: ToolResult<'draft_verify'>, programId: string, chain: {
  programData: string, slot: number, upgradeAuthority: string | null,
  sha256: string, bytes: number, paddingBytes: number, paddingZero: boolean
}) {
  check(v.verified && v.status === 'verified', 'Draft did not verify the deployment')
  check(v.commitment === 'finalized', 'Draft verification is not finalized')
  check(v.program_id === programId && v.program_data_address === chain.programData &&
    v.last_deployed_slot === chain.slot && v.upgrade_authority === chain.upgradeAuthority,
    'Draft deployment identity differs from finalized RPC')
  check(v.expected_sha256 === chain.sha256 && v.onchain_sha256 === chain.sha256, 'Draft SHA-256 mismatch')
  // Draft counts the entire allocation after the header but hashes only the executable.
  check(v.expected_bytes === chain.bytes && v.onchain_bytes === chain.bytes + chain.paddingBytes,
    'Draft byte count mismatch')
  check(v.trailing_zero_ok && chain.paddingZero, 'Draft padding check failed')
}

export function server(service: keyof typeof endpoints, trace: Trace) {
  const identity = {name: 'rattle-draft-proof', version: '1.0.0'}
  const client = new Client(identity)
  const endpoint = endpoints[service]
  const transport = new StreamableHTTPClientTransport(new URL(endpoint), {requestInit: {redirect: 'error'}})
  const tools = new Set<string>()
  const options = { timeout: 30_000 }
  return {
    close: () => client.close(),
    supports: (tool: Tool) => tools.has(tool),
    async connect() {
      await trace.measure(trace.mcp, service + '/initialize', async () => {
        await client.connect(transport, options)
        const {name, version} = client.getServerVersion()!
        return {name, version, protocol: transport.protocolVersion}
      }, {endpoint, client: identity})
      await trace.measure(trace.mcp, service + '/tools/list', async () => {
        const response = await client.listTools({}, options)
        return response.tools.filter(t => Object.hasOwn(schemas, t.name)).map(t => {
          tools.add(t.name)
          return {name: t.name, parameters: Object.keys(t.inputSchema.properties ?? {}), required: t.inputSchema.required}
        })
      }, {})
    },
    async call<T extends Tool>(name: T, args: Record<string, unknown>) {
      return trace.measure(trace.mcp, name, async () => {
        check(tools.has(name), 'MCP tool unavailable')
        const result = await client.callTool({name, arguments: args}, undefined, options)
        const text = z.object({type: z.literal('text'), text: z.string()})
        const data = result.structuredContent ?? JSON.parse(z.array(text).parse(result.content)[0].text)
        if (result.isError) {
          const code = z.string().regex(/^[a-z_]{1,48}$/).safeParse(data?.error)
          const next = z.iso.datetime().safeParse(data?.next_available_at)
          throw new Failure(name + ' refused' + (code.success ? ' (' + code.data + ')' : '') +
            (next.success ? ' · next available ' + next.data : ''))
        }
        // Strip unknown response keys before any logging. The capability only reaches upload.
        return schemas[name].parse(data) as ToolResult<T>
      }, args)
    }
  }
}
