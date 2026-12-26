import test from 'node:test'
import assert from 'node:assert/strict'
import { platform, ids } from './platform.js'
test('Заявки доступны студенту, владельцу и администратору', async (t) => {
  const { db, login } = await platform(t, [
    '013_profile',
    '016_reviews',
    '017_admin',
    '018_catalog',
    '019_owner',
    '020_applications',
  ])
  for (const table of ['categories', 'districts', 'centers', 'branches', 'courses'])
    await db.exec('update ' + table + " set publication='published'")
  const c = (await db.query('select * from courses limit 1')).rows[0]
  await db.query("update centers set verification='verified' where id=$1", [c.center_id])
  await db.query('insert into center_members(user_id,center_id) values($1,$2)', [ids[1], c.center_id])
  await login(3)
  const send = () =>
    db.query(
      "insert into applications(center_id,course_id,branch_id,kind,name,phone,consent) values($1,$2,$3,'enroll','Test','+998000000000',true)",
      [c.center_id, c.id, c.branch_id],
    )
  await send()
  await assert.rejects(send(), /limit/)
  await assert.rejects(db.exec("update applications set status='enrolled'"), /row-level/)
  for (const i of [4, 2]) {
    await login(i)
    assert.equal((await db.query('select phone from applications')).rows.length, 0)
  }
  await login(1)
  await db.exec("update applications set status='seen'")
  await login(3)
  assert.equal((await db.query('select status from application_events')).rows.length, 2)
})
