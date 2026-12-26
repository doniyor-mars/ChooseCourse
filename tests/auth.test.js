import test from 'node:test'
import assert from 'node:assert/strict'
import { platform, ids } from './platform.js'
test('Роли назначает только администратор другому пользователю', async (t) => {
  const { db, login } = await platform(t)
  await login(3)
  assert.deepEqual((await db.query('select role from profiles')).rows, [{ role: 'student' }])
  await assert.rejects(db.exec("update profiles set role='admin'"), /permission/)
  const assign = () => db.query("select assign_role($1,'moderator')", [ids[4]])
  await assert.rejects(assign(), /denied/)
  await login(0)
  await assign()
  await login(4)
  assert.equal((await db.query('select role from profiles')).rows[0].role, 'moderator')
})
