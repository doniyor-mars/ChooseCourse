import test from 'node:test'
import assert from 'node:assert/strict'
import { compareJournal } from '../scripts/db-status.mjs'
test('Release journal accepts only an exact ordered prefix of the verified chain',()=>{
  const local=[{version:'001',checksum:'a'},{version:'012',checksum:'b'},{version:'013',checksum:'c'}]
  const header='version,checksum\r\n'
  assert.deepEqual(compareJournal(local,header+'001,a\r\n012,b\r\n013,c\r\n'),[])
  assert.deepEqual(compareJournal(local,header+'"001","a"'),['012','013'])
  for (const mismatch of ['', '001,b','012,b','001,a\n001,a','001,a\n013,c','001,a\n012,b\n013,c\n014,d'])
    assert.throws(()=>compareJournal(local,header+mismatch))
})
