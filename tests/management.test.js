import test from 'node:test'
import assert from 'node:assert/strict'
import { platform, ids } from './platform.js'
const steps = ['013_profile', '016_reviews', '017_admin', '018_catalog']
test('CRUD, изоляция филиалов, цены и архив', async (t) => {
  const { db, login } = await platform(t, steps)
  const center = (
    await db.query("insert into centers(name,verification) values('Школа','verified') returning id")
  ).rows[0].id
  await db.query('insert into center_members(user_id,center_id) values($1,$2)', [ids[1], center])
  await db.exec(
    "update centers set verification='verified',publication='published' where name like '[ТЕСТ]%'",
  )
  await login(3)
  assert.equal((await db.query('select id from centers')).rows.length, 5)
  await login(1)
  await assert.rejects(db.exec("update centers set verification='suspended'"), /denied/)
  const branch = (await db.query('insert into branches(center_id) values($1) returning id', [center])).rows[0]
    .id
  await assert.rejects(db.query('update branches set rating=5 where id=$1', [branch]), /denied/)
  await assert.rejects(
    db.exec(
      "insert into courses(center_id,title) select id,'X' from centers where name like '[ТЕСТ]%' limit 1",
    ),
    /row-level/,
  )
  await assert.rejects(
    db.query("insert into courses(center_id,title,branch_id,publication) values($1,'ABC',$2,'published')", [
      center,
      branch,
    ]),
    /denied/,
  )
  await db.query("insert into courses(center_id,title,branch_id) values($1,'ABC',$2)", [center, branch])
  await login(0)
  await assert.rejects(db.query('delete from centers where id=$1', [center]), /Linked/)
  await db.query("update centers set publication='archived' where id=$1", [center])
  await login(3)
  assert.equal((await db.query("select id from courses where title='ABC'")).rows.length, 0)
})
