# Evidence guide

| Directory | What happened | Machine record | Timing and results |
|---|---|---|---|
| [benchmark](benchmark/) | Fresh deployment and all three checks in 14.677003 s | [proof.json](benchmark/proof.json) | [results.md](benchmark/results.md) |
| [three-checks](three-checks/) | Read-only verification via RPC, Rattle MCP and Draft MCP in 5.850 s | [proof.json](three-checks/proof.json) | [results.md](three-checks/results.md) |
| [original](original/) | Original read-only recompilation and verification in 5.394 s | [proof.json](original/proof.json) | [results.md](original/results.md) |
| [attempt-1](attempt-1/) | Fresh attempt stopped at the daily IP cap | [proof.json](attempt-1/proof.json) | [results.md](attempt-1/results.md) |
| [attempt-2](attempt-2/) | Second saved IP limit refusal in 2.596 s | [proof.json](attempt-2/proof.json) | [results.md](attempt-2/results.md) |
| [upstream](upstream/) | Apache-2.0 sample, license and benchmark inputs | [results.json](upstream/results.json) | [Revisions](upstream/README.md) |

## Fresh deployment

Codex invoked `npm run reproduce` once at commit `5b3b373a22038c3b9f7598e540cdf0b9565e03bb`. The [command transcript](benchmark/agent.json) preserves the complete command, combined output, exit status and wrapper timing. The [MCP transcript](benchmark/mcp.json) covers discovery, source, compilation, one reservation, upload, four status polls and both service checks. [RPC responses](benchmark/rpc.json) include a finalized snapshot at slot 535023987. The [signature index](benchmark/transactions.json) lists the setup, eight buffer writes and deployment at slot 535023977. The transcript and signature index were added to the [checksum manifest](benchmark/SHA256SUMS) after the run.

Draft reported 0.021447175 devnet SOL in rent. The deployment funded the 36-byte Program with 422,300 lamports and the 8,037-byte ProgramData with 21,024,875. The separate RPC rent estimate also totaled 21,447,175 lamports. Fees were 10,000 for setup, 40,000 for writes and 10,000 for deployment.

The default verification target now points to this lease. To check the earlier deployment while live, run `npm run verify -- EDHJVomfdpifc6heBCXEv5x6mXQ3auje2EHLrXbEkKb1 drf_af3f08563fd55723`.

## Earlier runs

The three-check run used commit `362d130c40e8b0f3064ce0bb86aaa8b8640bf0b2`. See the [agent excerpts](agent-verification.json), [discovered input schema](draft-verify-schema.json) with descriptions omitted, [MCP calls](three-checks/mcp.json) and [RPC reads](three-checks/rpc.json). The proof records `rpcVerified`, `rattleVerified` and `draftVerified` separately. Each is true on success, false on failure or null if skipped. The corresponding details are in `chain`, `rattleVerification` and `draftVerification`. Durations are per stage. The independent RPC context slot was 535021147 and the loader's last deployment slot was 535013541.

The original verification and first deployment attempt used the implementation in commit `b1c3be1dd84fb887bb781a5172dd3396816e3530`. The [npm lockfile](../package-lock.json) is bound to each proof by SHA-256. The [agent log excerpts](agent.json) record these script invocations. The original deployment predates this capture. No original agent transcript or monotonic start and end times were available. Block timestamps cannot establish source retrieval, compilation or agent latency.

Each directory records the exact source and executable in `amm.rt` and `amm.so`. The binaries in the two refused attempts are compiler output only. Both the [first trace](attempt-1/mcp.json) and [second trace](attempt-2/mcp.json) end at reservation. The latter came from a saved local run before the daily cap changed. No upload, deployment confirmation or subsequent verification was observed. The first recorder omitted any reset time. Later runs retain the validated `next_available_at` value when supplied.

## Independent byte check

Run from the repository root with Node 24 while the benchmark program is live. This short check reads the recorded address pair directly over public devnet RPC, without either MCP service. For PDA derivation, authority, funding and transaction checks use `npm run verify`.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const proof = JSON.parse(readFileSync('evidence/benchmark/proof.json'))
const file = readFileSync('evidence/benchmark/amm.so')
const response = await fetch('https://api.devnet.solana.com', {
  method: 'POST', headers: {'content-type':'application/json'},
  body: JSON.stringify({jsonrpc:'2.0', id:1, method:'getMultipleAccounts', params:[
    [proof.programId, proof.chain.programData], {encoding:'base64', commitment:'finalized'}
  ]})
})
assert.ok(response.ok)
const {result} = await response.json()
const [program, data] = result.value
assert.ok(program && data, 'Missing or closed program')
for (const a of [program, data]) assert.equal(a.owner, 'BPFLoaderUpgradeab1e11111111111111111111111')
assert.equal(program.executable, true)
assert.equal(data.executable, false)
const raw = Buffer.from(data.data[0], 'base64')
assert.equal(raw.readUInt32LE(0), 3)
assert.equal(raw.readBigUInt64LE(4), BigInt(proof.chain.slot))
const executable = raw.subarray(45, 45 + file.length)
const tail = raw.subarray(45 + file.length)
assert.deepEqual(executable, file)
assert.ok(tail.every(b => b === 0))
const sha256 = createHash('sha256').update(executable).digest('hex')
assert.equal(sha256, proof.binarySha256)
console.log({slot: result.context.slot, bytes: executable.length, padding: tail.length, sha256})
JS
```

## After the lease closes

Run `npm ci && npm test`. The tests verify all five manifests, reparse the saved finalized account data and deployment transaction, check every recorded buffer write against the binary and recompute rent and fees from the recorded responses. The mock transport supplies synthetic reservation, upload, polling and refusal responses for control-flow tests in temporary directories. Those tests create no public evidence.

The [original RPC transcript](original/rpc.json) contains the two base64 accounts from a single context slot, the parsed loader instruction, transaction signatures and balances, the buffer’s signature history, writes and fees, and rent queries. The [MCP transcript](original/mcp.json) contains the negotiated versions, tool parameters and selected request and response fields. Binary and source fields point to their exact files. Headers, session identifiers, lease credentials and free-form errors are excluded. These are normalized records, not signed attestations. Checksums detect local changes but cannot authenticate a recorder.

Timing uses Node’s monotonic `performance.now()` in milliseconds. Each stage has a UTC start and an offset from the run start. Totals include connection setup, discovery, calls, waits, checks, artifact writes and client cleanup. Report generation, npm startup, human input and AI inference are excluded. Per-call durations are nested inside stage durations. A single run gives no service latency guarantee.

Live verification requires the target accounts, indexed transaction history, Draft lease status and both advertised MCP verification tools, the pinned Rattle compiler and example. A changed compiler, an upgrade, closure, RPC pruning or rate limit can prevent success. This client checks the initial deployment only. The snapshots and source remain inspectable independently of those services.
