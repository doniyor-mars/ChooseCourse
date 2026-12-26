import test from 'node:test'
import assert from 'node:assert/strict'
import { platform } from './platform.js'
import { sql } from './database.js'
test('Очередь актуализации, публикация и очистка после всех миграций', async (t) => {
  const { db, login } = await platform(t, [
    '013_profile',
    '016_reviews',
    '017_admin',
    '018_catalog',
    '019_owner',
    '020_applications',
    '021_import',
    '025_release',
  ])
  await db.exec(await sql('cleanup_test'))
  await db.exec(await sql('seed_test'))
  await db.exec(await sql('seed_test'))
  await db.exec(
    "update centers set verification='verified'; update districts set publication='published'; update categories set publication='published'",
  )
  assert.equal((await db.query('select queue_price_checks() as n')).rows[0].n, 8)
  assert.equal((await db.query('select queue_price_checks() as n')).rows[0].n, 0)
  await login(3)
  await assert.rejects(db.exec('select queue_price_checks()'), /permission/)
  await db.exec('reset role; set role anon')
  assert.equal((await db.query('select id from courses')).rows.length, 8)
  await db.exec("insert into search_log(query,results_count) values ('test',0)")
  await db.exec("insert into search_log(query,results_count) select 'test',0 from generate_series(1,59)")
  await assert.rejects(
    db.exec("insert into search_log(query,results_count) values (' TEST ',0)"),
    /Rate limit/,
  )
  await assert.rejects(
    db.exec("insert into search_log(query,results_count) values ('user@example.com',0)"),
    /row-level/,
  )
})
