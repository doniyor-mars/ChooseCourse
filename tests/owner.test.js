import test from 'node:test'
import assert from 'node:assert/strict'
import { platform } from './platform.js'
test('Заявитель не получает права без решения администратора', async (t) => {
  const { db, login } = await platform(t, [
    '013_profile',
    '016_reviews',
    '017_admin',
    '018_catalog',
    '019_owner',
  ])
  await login(3)
  const id = (await db.query("insert into claims(name,proof) values('School','confirmation') returning id"))
    .rows[0].id
  const approve = () => db.query("select decide_claim($1,'verified','OK')", [id])
  await assert.rejects(approve(), /permission|denied/)
  await login(0)
  await approve()
  await login(3)
  assert.equal((await db.query('select role from profiles')).rows[0].role, 'owner')
  assert.equal((await db.query("update centers set description='OK' returning id")).rows.length, 1)
  await login(0)
  const center = (
    await db.query("update centers set publication='published' where name='School' returning id")
  ).rows[0].id
  await login(4)
  const other = (
    await db.query(
      "insert into claims(center_id,name,proof) values($1,'School','confirmation') returning id",
      [center],
    )
  ).rows[0].id
  await login(0)
  await db.query("select decide_claim($1,'verified','OK')", [other])
  await db.query("select decide_claim($1,'suspended','Stop')", [id])
  await login(4)
  assert.equal((await db.query("update centers set description='Second owner' returning id")).rows.length, 1)
  await login(3)
  assert.equal((await db.query("update centers set description='OK' returning id")).rows.length, 0)
})
