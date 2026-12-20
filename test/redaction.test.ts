import { test } from 'node:test'
import assert from 'node:assert/strict'
import { publicFields, reason } from '../src/trace.ts'
import { suspicious } from '../src/secrets.ts'

test('lease capability never enters either side of a transcript or an error', () => {
  const value = 'drfs_' + 'd'.repeat(48)
  const raw = {id:'public',lease_secret:value,so_base64:'abc', source:'program', files:{'examples/amm.rt':'program'}}
  assert.equal(JSON.stringify(publicFields(raw)).includes(value), false)
  assert.equal(reason(new Error(value)).includes(value), false)
  assert.equal(suspicious(value), true)
})
test('scan rejects credentials and personal paths', () => {
  for (const sample of ['Bearer '+ 'a'.repeat(20), 'ghp_'+'A'.repeat(36), '/Users/'+'example/project',
    JSON.stringify({session_token:String(123)}), JSON.stringify(Array(64).fill(4))]) assert.ok(suspicious(sample))
  assert.ok(!suspicious('Program ID and SHA-256'))
})
