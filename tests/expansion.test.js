import test from 'node:test'
import assert from 'node:assert/strict'
import { env } from 'node:process'
import { gemini } from '../server/gemini.js'
import { prepareCatalog, defaults, findCourses } from '../src/lib/catalog.js'
import { optionsFor, resolveOption, awards, provenRating } from '../src/lib/match.js'
import { extract } from '../src/lib/assistant.js'
import { directoryRows } from '../src/lib/directory.js'

const categories = [
  { id: 1, name: 'IT и технологии', slug: 'it' },
  { id: 2, name: 'Автошколы', slug: 'auto' },
]
const course = {
  id: 'c1',
  title: 'Python',
  category_id: 1,
  price_min: 500000,
  price_max: 500000,
  price_currency: 'UZS',
  payment_period: 'month',
  price_status: 'confirmed',
  price_source: 'https://example.org',
  price_checked_at: '2026-12-24',
  center_id: 'school',
  centers: {
    name: 'School',
    branches: [
      { id: 'a', city: 'Наманган' },
      { id: 'b', city: 'Китаб' },
    ],
    verification: 'verified',
  },
}
test('Aggregate only comparable amounts and shared information across programs',()=>{
 const resolve=second=>resolveOption({type:'center',branches:[],courses:[course,{...course,...second}]},'',null,()=>null)
 assert.equal(resolve({price_min:600000,price_max:600000}).price_max,600000)
 assert.equal(resolve({payment_period:'course'}).price_min,undefined)
 assert.equal(resolve({price_max:null}).price_max,undefined)
 assert.equal(resolve({price_source:null}).price_status,undefined)
})
test('Branch links, district hierarchy and evidence', () => {
  const data = prepareCatalog({ categories, districts: [], courses: [{ ...course, sites: [{ id: 'b' }] }] })
  const options = optionsFor(data.items)
  assert.equal(options.get('branch:a').courses.length, 0)
  assert.equal(options.get('branch:b').courses.length, 1)
  assert.equal(findCourses(data.items, { ...defaults, city: 'Китабский район' }).length, 1)
  assert.equal(findCourses(data.items, { ...defaults, city: 'Наманган' }).length, 0)
  assert.equal(extract('Какие IT-курсы доступны в Намангане?', data).category, '1')
  assert.equal(extract('Подбери автошколу с вечерними занятиями', data).category, '2')
  assert.equal(provenRating({ rating: 5, rating_count: 200, rating_source: 'test' }), null)
  assert.deepEqual(
    awards([course, { ...course, payment_period: 'lesson', price_min: 50, price_max: 50 }]).price,
    [],
  )
})
test('Pagination preserves evidence beyond 1000 rows', async () => {
  const rows = Array.from({ length: 1001 }, (_, id) => ({ id }))
  const db = {
    rpc() {
      return this
    },
    order() {
      return this
    },
    range(from, to) {
      this.page = rows.slice(from, to + 1)
      return this
    },
    abortSignal() {
      return this
    },
    retry() {
      return { data: this.page }
    },
  }
  assert.deepEqual(
    (await directoryRows(db, 'directory_sources', 'id', new AbortController().signal)).data,
    rows,
  )
})
test('Gemini contract with simulated provider and PostgREST', async (t) => {
  const saved = { ...env },
    original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
    for (const k of ['SUPABASE_SECRET_KEY', 'CATALOG_URL', 'CATALOG_PUBLISHABLE_KEY', 'GEMINI_API_KEY'])
      if (saved[k]) env[k] = saved[k]
      else delete env[k]
  })
  Object.assign(env, {
    GEMINI_API_KEY: 'isolated-test',
    SUPABASE_SECRET_KEY: 'sb_secret_testing',
    CATALOG_URL: 'https://test.invalid',
    CATALOG_PUBLISHABLE_KEY: 'sb_publishable_testing',
  })
  const ips = new Set(),
    actions = []
  let calls = 0,
    quota = false
  const courses = [course, { ...course, id: 'c2', price_min: 750000, price_max: 750000 }]
  globalThis.fetch = async (url, init) => {
    const u = new URL(url)
    if (u.pathname.endsWith('/ai_guard')) {
      assert.equal(init.headers.apikey, 'sb_secret_testing')
      const { p } = JSON.parse(init.body)
      actions.push(p)
      if (p.op === 'entry') {
        if (ips.has(p.ip)) return Response.json({ denied: 'rate' })
        ips.add(p.ip)
      }
      return Response.json({ revision: 1, ticket: actions.length, retry: 5 })
    }
    if (u.pathname.endsWith('/ai_candidates'))
      return Response.json(courses.map((item) => ({ id: item.id, item })))
    if (u.host === 'test.invalid')
      return Response.json({ categories, courses }[u.pathname.split('/').at(-1)] || [])
    assert.equal(u.hostname, 'generativelanguage.googleapis.com')
    assert.equal(init.headers['x-goog-api-key'], 'isolated-test')
    assert.ok(!init.body.includes('isolated-test'))
    calls++
    if (quota) return new Response('', { status: 429 })
    const body = JSON.parse(init.body)
    const payload = JSON.parse(body.contents[0].parts[0].text)
    const wrap = (text) => ({
      usageMetadata: { promptTokenCount: 10, totalTokenCount: 18 },
      candidates: [{ content: { parts: [{ text }] } }],
    })
    if (!payload.facts)
      return Response.json(
        wrap(
          JSON.stringify({
            search: 'Python',
            city: '',
            district: '',
            age: '',
            format: '',
            schedule: '',
            level: '',
            goal: '',
            max: 0,
            monthly: false,
            near: false,
          }),
        ),
      )
    const json = JSON.stringify({
      advice: 'Уточните расписание.',
      rows: payload.facts.map(({ key }) => ({
        key,
        reasons: ['topic', 'budget', 'age'],
        limitations: ['rating'],
      })),
    })
    assert.ok(u.pathname.endsWith(':generateContent'))
    if (payload.question) return Response.json(wrap(json))
    return new Response(
      [json.slice(0, 11), json.slice(11)].map((p) => 'data: ' + JSON.stringify(wrap(p)) + '\n\n').join(''),
      {headers:{'Content-Type':'text/event-stream'}},
    )
  }
  const run = async (body, remoteAddress, cookie = '') => {
    const events = []
    const res = {
      status(code) {
        this.code = code
        return this
      },
      json(x) {
        events.push(x)
      },
      setHeader() {},
      write(line) {
        this.headersSent = true
        events.push(JSON.parse(line))
      },
      end(line) {
        if (line) this.write(line)
      },
    }
    await gemini(
      { body, headers: { cookie }, socket: { remoteAddress: '192.0.2.' + remoteAddress.charCodeAt(0) } },
      res,
    )
    return events
  }
  const prefs = { max: '600000', subject: 'Python', period: 'month', format: '', age: '', schedule: '' }
  const comparison = { task: 'compare', ids: ['c1', 'c2'], prefs, distances: [null, null] }
  const events = await run(comparison, 'a')
  assert.deepEqual(
    events.filter((e) => e.stage).map((e) => e.stage),
    ['fetch', 'cost', 'program', 'location', 'match', 'recommend'],
  )
  assert.equal(events.at(-1).advice, 'Уточните расписание.')
  assert.deepEqual(events.at(-1).nominations.price, ['c1'])
  assert.deepEqual(events.at(-1).nominations.match, ['c1'])
  assert.ok(!events.find((e) => e.item?.id === 'c2').item.reasons.includes('budget'))
  assert.equal((await run(comparison, 'a'))[0].mode, 'quota')
  const guest = '__Host-cc-ai=' + 'a'.repeat(32)
  assert.equal((await run(comparison, 'b', guest)).at(-1).done, true)
  assert.equal((await run(comparison, 'z', guest)).at(-1).done, true)
  assert.equal(calls, 2)
  const search = { task: 'search', text: 'Python', lang: 'en' }
  assert.equal((await run(search, 'c')).at(-1).done, true)
  assert.equal(calls, 4)
  await run({ ...search, text: 'my name is Test, +998990000000' }, 'private')
  await run({ ...search, sql: 'select 1' }, 'private')
  assert.equal(calls, 4)
  quota = true
  assert.equal((await run({ ...search, text: 'Japanese' }, 'd'))[0].mode, 'quota')
  assert.equal(actions.filter((a) => a.op === 'reserve').length, 5)
  assert.equal(actions.filter((a) => a.op === 'settle' && a.output === 8).length, 4)
  assert.equal(actions.at(-1).op, 'cooldown')
})
