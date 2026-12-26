import test from 'node:test'
import assert from 'node:assert/strict'
import { normalize, duplicates, safeCell } from '../src/lib/import.js'
import { platform } from './platform.js'
test('Проверка данных и дублей', () => {
  assert.equal(normalize('centers', [{ name: ' школа ' }], [{ name: 'Школа' }])[0].duplicate, true)
  assert.ok(duplicates({ phone: '+998 90 123 45 67' }, { phone: '901234567' }))
  assert.ok(normalize('branches', [{ lat: 100, lon: 0 }])[0].invalid)
  assert.equal(safeCell('=2+2'), "'=2+2")
})
test('Импорт курсов различает нулевую цену, пропуск и неверную сумму', () => {
  const course = (price_min, price_max) =>
    normalize('courses', [{ center_id: 'c1', title: 'IELTS', price_min, price_max }])[0]
  const free = course('0', ' ')
  assert.equal(free.invalid, false)
  assert.equal(free.row.price_min, 0)
  assert.equal(free.row.price_max, undefined)
  const range = course('300\u00a0000', '2 147 483 647')
  assert.equal(range.invalid, false)
  assert.equal(range.row.price_min, 300000)
  assert.equal(range.row.price_max, 2147483647)
  assert.ok(course('500 000', '300 000').invalid)
  for (const value of ['-1', '1.5', '1e6', '0xff', '2 147 483 648']) {
    assert.ok(course(value, '').invalid, value)
    assert.ok(course('', value).invalid, value)
  }
})
test('Импорт создаёт только черновик и только один раз', async (t) => {
  const { db, login } = await platform(t, [
    '013_profile',
    '016_reviews',
    '017_admin',
    '018_catalog',
    '019_owner',
    '020_applications',
    '021_import',
  ])
  await login(0)
  const id = (
    await db.query(
      `insert into imports(source,source_url,target,payload) values('test','local','centers','[{"name":"Test"}]') returning id`,
    )
  ).rows[0].id
  const approve = () => db.query('select review_import($1,true)', [id])
  await approve()
  await assert.rejects(approve())
  assert.equal(
    (await db.query("select publication from centers where name='Test'")).rows[0].publication,
    'draft',
  )
  const dup = (
    await db.query(
      `insert into imports(source,source_url,target,payload) values('test','local','categories','[{"slug":"english","name":"Duplicate"}]') returning id`,
    )
  ).rows[0]
  await assert.rejects(db.query('select review_import($1,true)', [dup.id]), /Duplicate category/)
  await login(3)
  assert.equal((await db.query("select id from centers where name='Test'")).rows.length, 0)
})
