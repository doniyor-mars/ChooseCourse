import { test } from 'node:test'
import assert from 'node:assert/strict'
import { database, fixture, sql } from './database.js'

test('Повторное наполнение и очистка сохраняют справочники и чужие записи', async (t) => {
  const db = await database()
  t.after(() => db.close())
  await db.exec('create role anon; create role authenticated')
  await db.exec(await sql('migrations/001_catalog_indexes'))
  await assert.rejects(db.exec(await sql('migrations/001_catalog_indexes')))
  await db.exec('rollback')
  await db.exec(await sql('seed_test'))
  const data = await fixture(db)
  assert.equal(data.courses.length, 8)
  assert.equal(data.categories.length, 7)
  assert.equal(data.districts.length, 12)
  await db.exec(`create role guest; grant anon to guest;
    grant usage on schema public to guest;
    grant select,insert,delete,update on all tables in schema public to guest;
    grant usage on all sequences in schema public to guest;
    set role guest`)
  assert.equal((await db.query('select id from courses')).rows.length, 0)
  await assert.rejects(db.exec("insert into centers(name) values ('Нет доступа')"), /row-level security/)
  await db.exec("insert into search_log(query,results_count) values ('test',0)")
  assert.equal((await db.query('select * from search_log')).rows.length, 0)
  await db.exec('reset role')
  await db.exec("insert into reviews(center_id,body) select id,'test' from centers limit 1")
  await assert.rejects(db.exec(await sql('cleanup_test')), /Конфликт/)
  await db.exec('rollback; delete from reviews')
  await db.exec("insert into centers(name) values ('Другой центр')")
  await db.exec(await sql('cleanup_test'))
  await db.exec(await sql('cleanup_test'))
  assert.equal((await fixture(db)).courses.length, 0)
  assert.equal((await fixture(db)).categories.length, 7)
  assert.deepEqual((await db.query('select name from centers')).rows, [{ name: 'Другой центр' }])
})
