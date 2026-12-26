import test from 'node:test'
import assert from 'node:assert/strict'
import { filtersFrom, historyEntry, remember, sensitive } from '../src/lib/history.js'
test('История ограничена и не включает координаты', () => {
  let records = []
  for (let i = 0; i < 20; i++) records = remember(records, historyEntry({ search: 'Тест ' + i }, 0))
  assert.equal(records.length, 12)
  const entry = historyEntry({ search: '  тест   19 ', lat: 41, lon: 69 }, 2)
  assert.equal(remember(records, entry).length, 12)
  assert.equal(entry.filters.lat, undefined)
  assert.equal(filtersFrom({ sort: 'bad' }).sort, 'rating')
  assert.ok(sensitive('41.275, 69.205'))
  assert.ok(!sensitive('IELTS 6.5'))
})

test('UZS в ссылках очищается и проверяется до фильтрации', () => {
  assert.equal(filtersFrom({ min: '300 000', max: '1 000 000' }).max, '1000000')
  assert.equal(filtersFrom({ min: '000 000' }).min, '0')
  assert.equal(filtersFrom({ max: '001\u202f000\u00a0000' }).max, '1000000')
  for (const min of ['NaN', 'undefined', '-1000', '1.2', '9007199254740992'])
    assert.equal(filtersFrom({ min }).min, '')
})
