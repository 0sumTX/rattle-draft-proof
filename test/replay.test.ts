import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {cpSync, mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs'
import {resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {sha256} from '../src/proof.ts'
import {comparison} from '../src/report.ts'
import {suspicious} from '../src/secrets.ts'
import original from '../evidence/original/proof.json' with {type:'json'}
import latest from '../evidence/three-checks/proof.json' with {type:'json'}

for (const dir of ['evidence/original','evidence/attempt-1','evidence/three-checks']) {
  test('validate checksums and source provenance in ' + dir, () => {
    const read = (file: string) => readFileSync(dir + '/' + file)
    for (const line of read('SHA256SUMS').toString().trim().split('\n')) {
      const [digest,file] = line.split('  ')
      assert.equal(sha256(read(file)),digest,file)
    }
    const proof = JSON.parse(read('proof.json').toString())
    assert.equal(sha256(read('amm.rt')),proof.sourceSha256)
    assert.deepEqual(read('amm.rt'),readFileSync('evidence/upstream/amm.rt'))
    assert.equal(sha256(read('amm.so')),proof.binarySha256)
    assert.equal(read('amm.so').length,proof.binaryBytes)
    assert.equal(sha256(readFileSync('package-lock.json')),proof.lockfileSha256)
    assert.deepEqual(comparison(proof.binaryBytes),proof.upstream.benchmarks)
  })
}

const failures: Record<string,RegExp> = {
  refusal: /ip_daily_limit.*2030-01-01T00:00:00.000Z/,
  'negative-verdict': /Draft did not verify/,
  'missing-padding': /Unexpected service response/,
  'missing-tool': /Draft verification unavailable/,
  'rattle-count': /Rattle could not corroborate/
}
for (const fixture of ['verify','reproduce',...Object.keys(failures)]) {
  test('offline SDK replay · ' + fixture, t => {
    const dir = mkdtempSync(tmpdir() + '/rattle-proof-')
    t.after(() => rmSync(dir,{recursive:true,force:true}))
    for (const path of ['evidence/original','evidence/three-checks','evidence/upstream','package-lock.json'])
      cpSync(path,dir + '/' + path,{recursive:true})
    const mode = ['reproduce','refusal','missing-tool'].includes(fixture) ? 'reproduce' : 'verify'
    const child = spawnSync(process.execPath,[resolve('test/replay.ts'),mode],
      {cwd:dir,env:{FIXTURE:fixture},encoding:'utf8',timeout:15_000})
    assert.equal(child.status,failures[fixture] ? 1 : 0,child.stderr)
    const path = dir + '/runs/' + readdirSync(dir + '/runs')[0]
    const proof = JSON.parse(readFileSync(path + '/proof.json','utf8'))
    assert.equal(suspicious(readFileSync(path + '/mcp.json','utf8')),false)
    if (failures[fixture]) {
      assert.equal(proof.outcome,'failed')
      assert.match(proof.error,failures[fixture])
      if (fixture === 'negative-verdict' || fixture === 'missing-padding') {
        assert.equal(proof.rpcVerified,true)
        assert.equal(proof.rattleVerified,true)
        assert.equal(proof.draftVerified,false)
      }
      if (fixture === 'missing-tool') assert.ok(!proof.stages.some((s: {name:string}) => s.name === 'Reservation'))
      return
    }
    assert.equal(proof.outcome,'passed')
    assert.equal(proof.rpcVerified,true)
    assert.equal(proof.rpc.commitment,'finalized')
    assert.equal(proof.rattleVerified,true)
    assert.equal(proof.draftVerified,true)
    assert.deepEqual(proof.draftVerification,latest.draftVerification)
    assert.deepEqual(proof.rattleVerification,latest.rattleVerification)
    assert.deepEqual(proof.chain,fixture === 'reproduce' ? original.chain : latest.chain)
    assert.deepEqual(proof.deploy,original.deploy)
    assert.deepEqual(proof.feesLamports,original.feesLamports)
    assert.deepEqual(proof.rentEstimateLamports,original.rentEstimateLamports)
  })
}
