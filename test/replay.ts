// Child process only. Replace fetch before loading the CLI. There is no network fallback.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sha256} from '../src/proof.ts'

const fixture = process.env.FIXTURE
const capture = fixture === 'verify' ? 'benchmark' : 'three-checks'
const read = (name: string) => readFileSync('evidence/' + capture + '/' + name)
// Exercise both captures. The older one predates Draft's verification tool.
const rpc = JSON.parse((fixture === 'reproduce'
  ? readFileSync('evidence/original/rpc.json') : read('rpc.json')).toString())
const calls: {name: string, response: Record<string, unknown>}[] = JSON.parse(read('mcp.json').toString())
const saved = (name: string) => calls.findLast(c => c.name === name)!.response
const binary = read('amm.so')
const source = read('amm.rt').toString()
const lease = {...saved('draft_status'), max_bytes:binary.length}
const secret = 'drfs_' + 'x'.repeat(48)
const refused = fixture === 'refusal'
let reserved = false, uploaded = false, polls = 0

globalThis.fetch = async (url, init) => {
  if (init?.method === 'GET') return new Response(null, {status:405})
  const {id,method,params} = JSON.parse(String(init!.body))
  const reply = (result: unknown) => Response.json({jsonrpc:'2.0', id, result})
  if (new URL(String(url)).origin === 'https://api.devnet.solana.com') {
    const next = rpc.shift()
    assert.equal(next.name, method)
    assert.deepEqual(next.request.params, params)
    return reply(next.response)
  }
  const service = String(url) === 'https://0tx.io/mcp' ? 'draft' : 'rattle'
  if (method === 'initialize') return reply({protocolVersion:params.protocolVersion,
    serverInfo:{name:service,version:'offline'},capabilities:{tools:{}}})
  if (method === 'notifications/initialized') return new Response(null,{status:202})
  if (method === 'tools/list') {
    const list = calls.find(c => c.name === service + '/tools/list')!.response
    assert.ok(Array.isArray(list))
    const tools = fixture === 'missing-tool' ? list.filter(t => t.name !== 'draft_verify') : list
    return reply({tools:tools.map(({name}) => ({name,inputSchema:{type:'object'}}))})
  }
  assert.equal(method,'tools/call')
  const {name,arguments:args} = params
  const send = (data: unknown, isError=false) => reply({content:[{type:'text',text:JSON.stringify(data)}],isError})
  switch (name) {
    case 'get_example': return send({...saved(name),files:{'examples/amm.rt':source}})
    case 'compile_rattle':
      assert.equal(args.source,source)
      return send({...saved(name),so_base64:binary.toString('base64')})
    case 'draft_reserve':
      assert.equal(service,'draft')
      assert.equal(reserved,false)
      assert.deepEqual(args,{max_bytes:binary.length})
      reserved = true
      if (refused) return send({error:'ip_daily_limit',next_available_at:'2030-01-01T00:00:00.000Z',message:secret},true)
      return send({...lease,status:'ready',lease_secret:secret})
    case 'draft_upload':
      assert.ok(reserved && !uploaded)
      assert.deepEqual(args,{id:saved('draft_status').id,lease_secret:secret,
        so_base64:binary.toString('base64'),expected_sha256:sha256(binary)})
      uploaded = true
      return send({...lease,status:'deploying'})
    case 'draft_status':
      assert.equal(args.id, saved(name).id)
      if (process.argv[2] === 'reproduce') {
        assert.ok(uploaded)
        if (!polls++) return send({...lease,status:'deploying'})
      }
      return send(lease)
    case 'draft_verify':
      assert.equal(service,'draft')
      assert.deepEqual(args,{id:saved('draft_status').id})
      if (fixture === 'negative-verdict') return send({...saved(name),verified:false},false)
      if (fixture === 'missing-padding') return send({...saved(name),trailing_zero_ok:undefined},false)
      return send(saved(name))
    case 'verify_program':
      if (fixture === 'rattle-count') return send({...saved(name),deployed:{
        last_deployed_slot:saved('draft_verify').last_deployed_slot,account_bytes:1}})
      assert.equal(args.cluster,'devnet')
      assert.equal(args.source,source)
      return send(saved(name))
    case 'draft_info': return send(saved(name))
    default: throw new Error('Unexpected tool')
  }
}
await import('../src/run.ts')
assert.equal(reserved,process.argv[2] === 'reproduce' && fixture !== 'missing-tool')
assert.equal(uploaded,reserved && !refused)
if (!process.exitCode) assert.equal(rpc.length,0)
