import {address} from '@solana/addresses'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {checkDraft} from '../src/mcp.ts'
import original from '../evidence/original/proof.json' with {type:'json'}

const {chain, programId, binaryBytes, binarySha256} = original
const good = {
  verified: true, status: 'verified', commitment: 'finalized', verified_at: original.startedUtc,
  program_id: address(programId), program_data_address: address(chain.programData),
  expected_sha256: binarySha256, onchain_sha256: binarySha256,
  expected_bytes: binaryBytes, onchain_bytes: binaryBytes, trailing_zero_ok: true,
  last_deployed_slot: chain.slot, upgrade_authority: address(chain.upgradeAuthority)
} as const

test('Draft counts allocation padding but hashes only the executable', () => {
  const padded = {...chain, paddingBytes: 4, programDataBytes: chain.programDataBytes + 4}
  checkDraft({...good, onchain_bytes: binaryBytes + 4}, programId, padded)
  assert.throws(() => checkDraft(good, programId, padded))
})

for (const [field, value] of Object.entries({
  verified: false, status: 'mismatch', commitment: 'confirmed',
  expected_sha256: 'a'.repeat(64), onchain_sha256: 'b'.repeat(64),
  expected_bytes: binaryBytes - 1, onchain_bytes: binaryBytes + 1, trailing_zero_ok: false,
  program_id: chain.programData, program_data_address: programId,
  last_deployed_slot: chain.slot + 1, upgrade_authority: null
})) {
  test('Draft rejects disagreement in ' + field, () => {
    assert.throws(() => checkDraft({...good, [field]:value}, programId, chain))
  })
}
