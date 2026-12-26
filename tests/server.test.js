import test from 'node:test'
import assert from 'node:assert/strict'
import { env } from 'node:process'
import handler from '../api/assistant.js'
import sitemap from '../api/sitemap.js'
import { serverCatalog } from '../server/catalog.js'
const id = '10000000-0000-4000-8000-000000000001'
function response() {
  return {
    setHeader() {
      return this
    },
    status(n) {
      this.code = n
      return this
    },
    json(data) {
      this.data = data
    },
    end(data) {
      this.data = data
    },
  }
}
test('API принимает только известные идентификаторы, XML содержит реальные категории', async (t) => {
  const original = globalThis.fetch
  const values = {
    LLM_URL: 'https://provider.invalid',
    LLM_MODEL: 'test',
    LLM_KEY: 'isolated',
    CATALOG_URL: 'https://project.invalid',
    CATALOG_PUBLISHABLE_KEY: 'sb_publishable_local',
    LLM_STREAM: 'false',
    SITE_URL: 'https://example.invalid',
  }
  const saved = { ...env }
  Object.assign(env, values)
  t.after(() => {
    globalThis.fetch = original
    for (const key of Object.keys(values)) {
      if (saved[key]) env[key] = saved[key]
      else delete env[key]
    }
  })
  let calls = 0
  globalThis.fetch = async (url) => {
    const path = new URL(url).pathname
    if (new URL(url).host === 'provider.invalid') {
      const content = calls++
        ? {
            rank: [
              { id, reason: 'topic' },
              { id: '10000000-0000-4000-8000-000000000002', reason: 'age' },
            ],
          }
        : { format: 'online' }
      return Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] })
    }
    if (path.endsWith('courses')) return Response.json([{ id, title: 'Python', format: 'online' }])
    if (path.endsWith('categories')) return Response.json([{ slug: 'programming' }])
    return Response.json([])
  }
  const res = response()
  await handler({ method: 'POST', socket: { remoteAddress: 'test' }, body: { text: 'Python online' } }, res)
  assert.deepEqual(res.data.rank, [{ id, reason: 'topic' }])
  await sitemap({ url: '/sitemap.xml' }, res)
  assert.ok(res.data.includes('/courses/programming'))
  env.CATALOG_PUBLISHABLE_KEY = 'invalid'
  assert.throws(serverCatalog)
})
