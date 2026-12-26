import test from 'node:test'
import assert from 'node:assert/strict'
import { distance, meters, locate } from '../src/lib/geo.js'
import { defaults, findCourses } from '../src/lib/catalog.js'
test('Расстояние по прямой и форматирование', () => {
  const p = { lat: 0, lon: 0 }
  assert.equal(distance(p, p), 0)
  assert.equal(Math.round(distance(p, { lat: 0, lon: 1 })), 111195)
  assert.equal(distance(p, { lat: null, lon: 1 }), null)
  assert.equal(distance(p, { lat: 95, lon: 1 }), null)
  assert.deepEqual([350, 850, 1200, 3700, 12000].map(meters), ['350 м', '850 м', '1,2 км', '3,7 км', '12 км'])
})
test('Ближайший филиал, радиус, онлайн и пропущенные координаты', () => {
  const p = { lat: 41, lon: 69 }
  const course = { path: [], branches: [{ ...p, lat: 42 }, p] }
  const items = [{ ...course, format: 'online' }, { ...course, branches: [{}] }, course]
  const filters = { ...defaults, sort: 'near' }
  assert.equal(findCourses(items, filters, p)[0].best.distance, 0)
  assert.equal(findCourses(items, { ...filters, radius: '1' }, p).length, 1)
})

test('Безопасный контекст, поддержка и ошибки геолокации', async (t) => {
  const env = globalThis
  const original = Object.getOwnPropertyDescriptor(env, 'window')
  const geo = Object.getOwnPropertyDescriptor(env.navigator, 'geolocation')
  t.after(() => {
    if (original) Object.defineProperty(env, 'window', original)
    else delete env.window
    if (geo) Object.defineProperty(env.navigator, 'geolocation', geo)
    else delete env.navigator.geolocation
  })
  env.window = { isSecureContext: false }
  await assert.rejects(locate(), /HTTPS/)
  env.window.isSecureContext = true
  await assert.rejects(locate(), /не поддерживает/)
  for (const [code, message] of [
    [1, /запрещён/],
    [2, /недоступно/],
    [3, /время/],
  ]) {
    env.navigator.geolocation = { getCurrentPosition: (_, fail) => fail({ code }) }
    await assert.rejects(locate(), message)
  }
})
