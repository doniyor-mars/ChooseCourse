import { test } from 'node:test'
import assert from 'node:assert/strict'
import { merge } from '../src/lib/library.js'
import { platform, ids } from './platform.js'
test('Объединение и приватность профиля, истории и аватаров', async (t) => {
  const { db, login } = await platform(t, ['013_profile'])
  const a = { favorites: ['course:1', 'center:2'], comparison: ['1', '2', '3'] }
  assert.deepEqual(merge(a, { favorites: ['course:1'], comparison: ['3', '4', '5'] }).comparison, [
    '1',
    '2',
    '3',
    '4',
  ])
  assert.deepEqual(merge(a, a).favorites, a.favorites)
  await login(3)
  await db.exec('insert into user_library default values')
  const image = () => db.query("insert into storage.objects values('avatars',$1)", [ids[3] + '/photo.webp'])
  await image()
  await login(4)
  await assert.rejects(image(), /row-level/)
  assert.equal((await db.query('select * from user_library')).rows.length, 0)
})
