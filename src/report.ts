import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { elapsed, reduction, sha256 } from './proof.ts'
import { suspicious } from './secrets.ts'
import type { ToolResult } from './mcp.ts'
import type { Trace } from './trace.ts'
import type { devnet } from './rpc.ts'
import benchmarks from '../evidence/upstream/results.json' with {type:'json'}

type Rpc = ReturnType<typeof devnet>
export type Results = {
  programId?: string, leaseId?: string, expiresUtc?: string,
  sourceSha256?: string, compiler?: string, binaryBytes?: number, binarySha256?: string,
  rpc?: Awaited<ReturnType<Rpc['genesis']>>,
  chain?: Awaited<ReturnType<Rpc['verify']>>,
  deploy?: Awaited<ReturnType<Rpc['deploy']>>,
  draftRentSol?: string, rentEstimateLamports?: Awaited<ReturnType<Rpc['rent']>>,
  feesLamports?: Awaited<ReturnType<Rpc['fees']>>,
  rpcVerified: boolean | null, rattleVerified: boolean | null, draftVerified: boolean | null,
  rattleVerification?: ToolResult<'verify_program'>, draftVerification?: ToolResult<'draft_verify'>,
  error?: string
}

export function comparison(bytes: number) {
  const published = benchmarks.programs.filter(p => p.program === 'amm')
  return published.map(p => ({
    implementation: p.implementation, publishedBytes: p.size, publishedMeanSwapCU: p.cu,
    publishedProgramDataLamports: p.deploy_lamports,
    reductionPercent: reduction(bytes, p.size)
  }))
}

export function report(dir: string, mode: string, trace: Trace, result: Results) {
  const totalMs = elapsed(trace.start, performance.now())
  const endedUtc = new Date().toISOString()
  const {programId, chain, deploy, binaryBytes, error} = result
  const outcome = error ? 'failed' : 'passed'
  const benchmarks = binaryBytes ? comparison(binaryBytes) : []
  const proof = {
    mode, outcome, startedUtc: trace.startedUtc, endedUtc, totalMs, stages: trace.stages,
    node: process.version, platform: process.platform, arch: process.arch,
    lockfileSha256: sha256(readFileSync('package-lock.json')),
    ...result, upstream: {
      repository: 'https://github.com/RattleSolana/rattlec',
      snapshot: '109dccc01e11351735b1d96b33fba8f4c6960118',
      benchmarkCompiler: '7c7895312b7e1ec26ba1a2982d915fbfc209e749',
      mcpRelease: 'da7cd5e55b7df3d77e53b5337ac7e12ae05cd365', benchmarks
    }
  }

  const lines = [
    '# Devnet ' + mode + ' · ' + outcome, '',
    '**' + totalMs + ' ms** from ' + trace.startedUtc + ' to ' + endedUtc + '.',
    'Client elapsed time includes network waits and polling. It excludes process startup, writing this report, model inference and human interaction.', '',
    ...(error ? ['Failure in ' + trace.stages.at(-1)?.name + ' — ' + error, ''] : []),
    '| Stage | Start offset (ms) | Duration (ms) |', '|---|---:|---:|',
    ...trace.stages.map(s => '| ' + s.name + (s.error ? ' (failed)' : '') + ' | ' + s.offsetMs + ' | ' + s.durationMs + ' |'), '',
    '## Verification', '',
    ...Object.entries({
      'Independent finalized RPC byte comparison': result.rpcVerified,
      'Rattle MCP source verification': result.rattleVerified,
      'Draft MCP deployment verification': result.draftVerified
    }).map(([name, passed]) => '- ' + name + ' · ' + (passed === null ? 'not run' : passed ? 'passed' : 'failed')),
    '', '## Evidence', ''
  ]
  if (programId) lines.push('- [' + programId + '](https://explorer.solana.com/address/' + programId +
    '?cluster=devnet) · [Draft preview](https://0tx.io/draft/p/' + programId + ') · lease expires ' + result.expiresUtc)
  if (result.sourceSha256) lines.push('- Source SHA-256 ' + result.sourceSha256)
  if (binaryBytes) lines.push('- Rattle ' + result.compiler + ' compiled ' + binaryBytes + ' bytes · SHA-256 ' + result.binarySha256)
  if (chain) lines.push(
    '- Finalized ProgramData ' + chain.programData + ' at context slot ' + chain.finalizedContextSlot,
    '- Deployed slot ' + chain.slot + ' · upgrade authority ' + chain.upgradeAuthority,
    '- All ' + chain.bytes + ' bytes match · ' + chain.paddingBytes + ' trailing bytes · no nonzero padding')
  if (deploy) lines.push(
    '- [Deployment transaction](https://explorer.solana.com/tx/' + deploy.signature + '?cluster=devnet) · block time ' + deploy.blockTimeUtc,
    '- Draft reported ' + result.draftRentSol + ' devnet SOL · on-chain funding ' + deploy.programLamports +
      ' + ' + deploy.programDataLamports + ' = ' + deploy.fundedLamports + ' lamports (Program + ProgramData)')
  if (result.rentEstimateLamports) lines.push('- RPC rent estimate at run time ' + result.rentEstimateLamports.total + ' lamports for both accounts')
  const fees = result.feesLamports
  if (fees) lines.push('- Fees across ' + fees.transactions + ' transactions · setup ' + fees.setup +
    ' + writes ' + fees.writes + ' + deploy ' + fees.deploy + ' = ' + fees.total + ' lamports')
  const draft = result.draftVerification
  if (draft) lines.push('- Draft reported ' + draft.status + ' at ' + draft.commitment +
    ' · expected ' + draft.expected_bytes + ' bytes · allocated ' + draft.onchain_bytes +
    ' bytes · zero padding check ' + draft.trailing_zero_ok + ' · on-chain SHA-256 ' + draft.onchain_sha256)
  if (benchmarks.length) lines.push('', '## Published upstream AMM results', '',
    'Reductions compare this run’s compiled size with each published size. CU and other builds were not reproduced.', '',
    '| Implementation | Bytes | Mean swap CU | ProgramData rent (lamports) | Size reduction |',
    '|---|---:|---:|---:|---:|',
    ...benchmarks.map(b => '| ' + [b.implementation,b.publishedBytes,b.publishedMeanSwapCU,b.publishedProgramDataLamports,b.reductionPercent + '%'].join(' | ') + ' |'))
  const files: Record<string, string> = {'results.md': lines.join('\n') + '\n'}
  for (const [key, value] of Object.entries({proof, mcp: trace.mcp, rpc: trace.rpc}))
    files[key + '.json'] = JSON.stringify(value, null, 2) + '\n'
  for (const [file, content] of Object.entries(files)) {
    if (suspicious(content)) throw new Error('Unsafe evidence withheld')
    writeFileSync(dir + '/' + file, content)
  }
  const sums = readdirSync(dir).sort().map(f => sha256(readFileSync(dir + '/' + f)) + '  ' + f)
  writeFileSync(dir + '/SHA256SUMS', sums.join('\n') + '\n')
  console.log(outcome, totalMs + ' ms', dir, error ?? '')
}
