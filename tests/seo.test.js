import test from 'node:test'
import assert from 'node:assert/strict'
import { slug, xml, centerPath } from '../src/lib/slug.js'
test('Публичные URL и XML', () => {
  assert.equal(slug('Ташкент'), 'tashkent')
  assert.equal(slug('Чиланзар'), 'chilanzar')
  const c = { name: 'English Hub', id: '1' }
  assert.equal(centerPath(c, [c]), '/centers/english-hub')
  assert.equal(xml('A&B'), 'A&amp;B')
})
