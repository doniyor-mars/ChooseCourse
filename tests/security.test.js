import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { platform, ids } from './platform.js'
import { sql } from './database.js'
import { catalogFields } from '../src/lib/fields.js'
import '../scripts/migrations.mjs'

test('Вся цепочка, изоляция ролей, публикация и Storage', async (t) => {
  const files = readdirSync('migrations')
    // Preserve the original release's seeded security regression suite.
    .filter((f) => f.endsWith('.sql') && Number(f.slice(0,3))<=27)
    .sort()
  assert.equal(files.length, 12)
  const { db, login } = await platform(
    t,
    files.slice(2).map((f) => f.slice(0, -4)),
  )
  const rows = async (q, p = []) => (await db.query(q, p)).rows
  const count = async (q) => (await rows('select count(*)::int n from ' + q))[0].n
  const guest = () => db.exec("reset role; set test.uid=''; set role anon")
  assert.equal(await count("pg_tables where schemaname='public'"), 22)
  assert.equal(await count("pg_tables where schemaname='public' and rowsecurity"), 22)
  assert.equal(await count('cc.migrations'), 12)
  assert.equal(await count('storage.buckets'), 2)
  await db.exec(
    "begin; insert into search_log(query,results_count) select 'Python',2 from generate_series(1,5); insert into search_log(query,results_count) select 'private note',2 from generate_series(1,6);set local role anon",
  )
  assert.deepEqual(await rows('select * from public.popular_topics()'), [{ topic: 'Python' }])
  await db.exec('rollback')
  assert.equal(
    await count("pg_constraint where connamespace='public'::regnamespace and not convalidated"),
    0,
  )
  assert.equal(
    await count(
      "pg_index join pg_class c on c.oid=indrelid where c.relnamespace='public'::regnamespace and (not indisvalid or not indisready)",
    ),
    0,
  )
  assert.equal(
    await count(
      "(select indrelid,indkey from pg_index join pg_class c on c.oid=indrelid where c.relnamespace='public'::regnamespace group by 1,2 having count(*)>1) i",
    ),
    0,
  )
  for (const role of ['anon', 'authenticated']) {
    assert.equal(
      await count(
        "pg_class where relkind='r' and relnamespace='public'::regnamespace and has_table_privilege('" +
          role +
          "',oid,'TRUNCATE,REFERENCES,TRIGGER')",
      ),
      0,
    )
  }
  assert.equal(await count('courses'), 8)
  assert.equal(await count("courses where publication<>'draft'"), 0)
  await assert.rejects(db.exec(await sql('migrations/025_release')), /Unexpected migration/)
  await db.exec('rollback')
  const c = (
    await rows('select * from courses where branch_id is not null and category_id is not null limit 1')
  )[0]
  await db.query('insert into center_members(user_id,center_id) values($1,$2)', [ids[1], c.center_id])
  await guest()
  assert.equal(await count('centers'), 0)
  assert.equal(await count('public.catalog_summary()'), 0)
  for (const [table, fields] of Object.entries(catalogFields)) {
    await rows('select ' + fields + ' from ' + table)
    await assert.rejects(db.exec('select provenance from ' + table), /permission/)
  }
  await assert.rejects(db.exec('select user_id from feedback'), /permission/)
  await assert.rejects(db.exec('select * from cc.migrations'), /permission/)
  await assert.rejects(
    db.exec("insert into search_log(query,results_count,created_at) values('abc',1,now())"),
    /permission/,
  )
  await login(0)
  for (const table of ['centers', 'categories', 'branches', 'districts', 'courses'])
    await db.exec('update ' + table + " set publication='published'")
  for (const verification of ['pending', 'rejected', 'suspended', 'verified']) {
    await login(0)
    await db.query('update centers set verification=$1 where id=$2', [verification, c.center_id])
    await guest()
    assert.equal((await rows('select course_id from public.catalog_summary() where course_id=$1',[c.id])).length,Number(verification==='verified'))
    assert.equal(
      (await rows('select id from courses where id=$1', [c.id])).length,
      Number(verification === 'verified'),
    )
  }
  await login(0)
  await assert.rejects(db.exec('update branches set lat=91'), /coordinates/)
  await assert.rejects(db.exec('update courses set price_min=10,price_max=1'), /price_bounds/)
  await db.query("update categories set publication='draft' where id=$1", [c.category_id])
  await login(3)
  const apply = () =>
    db.query(
      "insert into applications(center_id,course_id,branch_id,kind,name,phone,consent) values($1,$2,$3,'enroll','Test','+998000000000',true)",
      [c.center_id, c.id, c.branch_id],
    )
  await assert.rejects(apply(), /Invalid course/)
  await login(0)
  await db.exec("update categories set publication='published';update courses set price_status='confirmed'")
  await db.exec("update districts set publication='archived'")
  await login(3)
  await assert.rejects(apply(), /Invalid course/)
  await login(0)
  await db.exec("update districts set publication='published'")
  await login(3)
  await apply()
  const upload = () =>
    db.query("insert into storage.objects values('center-media',$1)", [c.center_id + '/photo.webp'])
  await assert.rejects(upload(), /row-level/)
  await login(2)
  await assert.rejects(db.exec("insert into claims(name,proof) values('School','proof')"), /row-level/)
  assert.equal(await count('applications'), 0)
  await login(1)
  await upload()
  await db.exec("update applications set status='enrolled'")
  await db.query("update courses set description='Edited' where id=$1", [c.id])
  assert.deepEqual(await rows('select publication,price_status from courses where id=$1', [c.id]), [
    { publication: 'draft', price_status: 'confirmed' },
  ])
  await assert.rejects(db.query("update courses set publication='published' where id=$1", [c.id]), /denied/)
  await login(3)
  assert.equal((await rows("update applications set status='cancelled' returning id")).length, 0)
  await login(4)
  assert.equal(await count('applications'), 0)
})
