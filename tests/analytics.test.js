import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groups, means, freshness } from '../src/lib/analytics.js'
test('Статистика использует только известные цены', () => {
  assert.deepEqual(
    groups(['a', 'b', 'b'], (v) => v),
    [
      ['b', 2],
      ['a', 1],
    ],
  )
  assert.deepEqual(
    means([{ price_currency: 'UZS', price_min: 1, price_max: 5 }, {}], () => 'IT'),
    [['IT · —', 3]],
  )
  assert.equal(freshness({}), 'Устарело')
})
