import test from 'node:test'
import assert from 'node:assert/strict'
import { route, parseRoute } from '../src/api/geoapify.js'
import { mapPlaces } from '../src/lib/places.js'

test('GeoJSON, пустой ответ и ключ', async () => {
  const result = parseRoute({
    geometry: {
      type: 'MultiLineString',
      coordinates: [
        [
          [69, 41],
          [70, 42],
        ],
      ],
    },
    properties: { distance: 500, time: 200 },
  })
  assert.deepEqual(result.line, [
    [
      [41, 69],
      [42, 70],
    ],
  ])
  assert.throws(() => parseRoute(null), /не найден/)
  const p = { lat: 41, lon: 69 }
  await assert.rejects(route(p, p, 'walk'), /Ключ/)
  await assert.rejects(route({}, p, 'walk'), /точки/)
})
test('Общий филиал не создаёт несколько маркеров', () => {
  const c = {
    branches: [
      { id: 'a', lat: 41, lon: 69 },
      { id: 'b', lat: null, lon: 68 },
    ],
  }
  const places = mapPlaces([c, c, { ...c, format: 'online' }])
  assert.equal(places.size, 1)
  assert.equal(places.get('a').courses.length, 2)
})
