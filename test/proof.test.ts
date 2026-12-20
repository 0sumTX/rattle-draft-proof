import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getAddressEncoder, address } from '@solana/addresses'
import { LOADER, checkAccounts, checkArtifact, sha256, reduction, elapsed, requireFree } from '../src/proof.ts'

const id = 'EDHJVomfdpifc6heBCXEv5x6mXQ3auje2EHLrXbEkKb1'
const pda = 'CDZojPxYsMfQ81iGFgpqxryFTiEr8xo8X93qXG1qhJJJ'
const binary = Buffer.from('7f454c460001020000', 'hex') // Ends in real zeros.
const account = (data: Buffer, executable: boolean) => ({
  owner: LOADER, executable, data: [data.toString('base64'), 'base64'] as [string, 'base64'], space: data.length, lamports: 1
})
const program = account(Buffer.concat([Buffer.from([2, 0, 0, 0]), Buffer.from(getAddressEncoder().encode(address(pda)))]), true)
function programData(tail: number[] = [], flag = 1) {
  const header = Buffer.alloc(45)
  header.writeUInt32LE(3)
  header.writeBigUInt64LE(4294967301n, 4)
  header[12] = flag
  return account(Buffer.concat([header, binary, Buffer.from(tail)]), false)
}

test('loader v3 preserves all executable bytes and reads the u64 slot', async () => {
  const checked = await checkAccounts(id, [program, programData()], binary)
  assert.equal(checked.slot, 4294967301)
  assert.equal(checked.programData, pda)
  assert.equal(checked.sha256, sha256(binary))
  assert.equal(checked.paddingBytes, 0)
})
test('zero padding is separate even with no upgrade authority', async () => {
  const checked = await checkAccounts(id, [program, programData([0, 0, 0], 0)], binary)
  assert.equal(checked.paddingBytes, 3)
  assert.equal(checked.upgradeAuthority, null)
})
test('nonzero allocation tail fails', () =>
  assert.rejects(checkAccounts(id, [program, programData([0, 4])], binary), /padding/))
test('equal length mismatch fails', () =>
  assert.rejects(checkAccounts(id, [program, programData()], Buffer.alloc(binary.length)), /mismatch/))
test('short allocation fails', () =>
  assert.rejects(checkAccounts(id, [program, programData()], Buffer.concat([binary, Buffer.of(0)])), /short/))
test('wrong program address fails PDA check', () =>
  assert.rejects(checkAccounts(pda, [program, programData()], binary), /address/))
test('both owners are checked', async () => {
  for (const pair of [[{...program, owner: id}, programData()], [program, {...programData(), owner: id}]])
    await assert.rejects(checkAccounts(id, pair, binary), /owner/)
})
test('invalid state or authority flag fails', async () => {
  await assert.rejects(checkAccounts(id, [program, programData([], 2)], binary), /authority/)
  await assert.rejects(checkAccounts(id, [program, account(Buffer.alloc(80), false)], binary), /ProgramData/)
})
test('missing or expired deployment fails', () =>
  assert.rejects(checkAccounts(id, [program, null], binary), /missing or expired/))
test('corrupted compiler output fails before reservation', () => {
  const artifact = Buffer.alloc(64)
  artifact.write('\x7fELF')
  const manifest = { bytes: artifact.length, sha256: sha256(artifact) }
  artifact[63] = 77
  assert.throws(() => checkArtifact(artifact, manifest), /digest/)
})
test('paid, unavailable or non-devnet service cannot reserve', () => {
  const ok = { network: 'solana-devnet', free: true, paused: false, price_usdc: '0.00',
    pool: {in_stock: true, available_slots: 1}, limits: {max_bytes: 100} }
  requireFree(ok, 100)
  for (const bad of [{network:'other'}, {price_usdc:'0.01'}, {free:false}, {paused:true},
    {pool:{...ok.pool, available_slots:0}}]) assert.throws(() => requireFree({...ok,...bad}, 100))
  assert.throws(() => requireFree(ok, 101))
})
test('durations use the difference in monotonic milliseconds', () => {
  assert.equal(elapsed(1234.56789, 2468.12345), 1233.556)
})
test('size reductions use the alternative as denominator', () => {
  assert.equal(reduction(7992, 12104), 33.97)
  assert.equal(reduction(50, 100), 50)
  assert.equal(reduction(120, 100), -20)
})
