import test from 'node:test'
import assert from 'node:assert/strict'
import { platform } from './platform.js'
test('Модерация, запрет повторного голосования, редактирование', async (t) => {
  const { db, login } = await platform(t, ['013_profile', '016_reviews', '017_admin', '018_catalog'])
  await db.exec("update centers set publication='published',verification='verified'")
  await login(3)
  const id = (
    await db.query(
      "insert into feedback(center_id,body,rating) select id,'Тестовый отзыв',5 from centers limit 1 returning id",
    )
  ).rows[0].id
  const publish = () => db.query("select review_action($1,'published')", [id])
  await assert.rejects(publish(), /denied/)
  await login(2)
  await publish()
  await login(4)
  const vote = () => db.query('insert into votes(feedback_id) values ($1)', [id])
  await vote()
  await assert.rejects(vote(), /duplicate/)
  await db.exec('delete from feedback')
  await login(0)
  await db.exec("update centers set verification='rejected'")
  await login(4)
  assert.equal((await db.query('select id from feedback')).rows.length, 0)
  await assert.rejects(db.exec('select user_id from feedback'), /permission/)
  await login(3)
  assert.equal(
    (await db.query("update feedback set body='Обновлено' returning status")).rows[0].status,
    'pending',
  )
})
