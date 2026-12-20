import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkDeploy, parseSol} from '../src/rpc.ts'
import {LOADER} from '../src/proof.ts'

test('SOL decimal parsing retains individual lamports', () => {
  assert.equal(parseSol('0.021447175'), 21447175n)
  assert.equal(parseSol('1.1'), 1100000000n)
  assert.throws(() => parseSol('0.0000000001'))
})

test('only a successful deployment for both accounts at the executable slot counts', () => {
  const info = {programAccount:'program',programDataAccount:'pda',authority:'wallet',payerAccount:'wallet',
    bufferAccount:'buffer',maxDataLen:5}
  const tx = {
    transaction:{signatures:['sig'],message:{
      accountKeys: ['wallet','program','pda'].map(pubkey=>({pubkey,signer:true})),
      instructions:[{programId:LOADER,parsed:{type:'deployWithMaxDataLen',info}}]
    }},
    slot:42,blockTime:1,meta:{err:null,fee:10,preBalances:[40,0,0],postBalances:[0,10,20]}
  }
  const chain = {programData:'pda',slot:42,upgradeAuthority:'wallet',programDataBytes:50}
  const verify = () => checkDeploy(tx,'sig','program',chain)
  assert.equal(verify().fundedLamports,30)
  tx.slot = 45
  assert.throws(verify)
  tx.slot = 42
  info.programDataAccount = 'other'
  assert.throws(verify)
  info.programDataAccount = 'pda'
  tx.transaction.signatures[0] = 'different'
  assert.throws(verify)
})
