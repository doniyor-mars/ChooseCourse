// Local PostgREST and ephemeral JWT issuer simulate the Supabase gateway.
// Only --live-gemini enables a provider request. Never use hosted Supabase or any real data credentials.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createHmac, randomBytes } from 'node:crypto'
import { Buffer } from 'node:buffer'
import { readFileSync } from 'node:fs'
import { env } from 'node:process'
import { parseEnv } from 'node:util'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { setTimeout as pause } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { admission } from '../server/guard.js'
import { serverCatalog, references, candidates } from '../server/catalog.js'
import handler from '../api/assistant.js'

export async function verifyRest({ tools, config, query, live }) {
  assert.equal(config.host, '127.0.0.1')
  const probe = createServer()
  await new Promise((ok, fail) => probe.once('error', fail).listen(0, config.host, ok))
  const port = probe.address().port
  await new Promise((ok) => probe.close(ok))
  const secret = randomBytes(32).toString('hex')
  const password = randomBytes(32).toString('hex')
  await query(
    "create role cc_api login noinherit password '" + password + "';grant anon,service_role to cc_api",
  )
  const encode = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const payload =
    encode({ alg: 'HS256', typ: 'JWT' }) +
    '.' +
    encode({ role: 'service_role', exp: Math.floor(Date.now() / 1000) + 300 })
  const token = payload + '.' + createHmac('sha256', secret).update(payload).digest('base64url')
  const base = 'http://127.0.0.1:' + port
  const child = spawn(join(tools, 'postgrest', 'postgrest.exe'), [], {
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'pipe'],
    env: {
      SystemRoot: env.SystemRoot,
      PATH:
        join(tools, 'node_modules', '@embedded-postgres', 'windows-x64', 'native', 'bin') + ';' + env.PATH,
      TEMP: env.TEMP,
      TMP: env.TMP,
      PGRST_DB_URI:
        'postgresql://cc_api:' + password + '@127.0.0.1:' + config.port + '/postgres?sslmode=disable',
      PGRST_SERVER_HOST: '127.0.0.1',
      PGRST_SERVER_PORT: String(port),
      PGRST_DB_ANON_ROLE: 'anon',
      PGRST_JWT_SECRET: secret,
    },
  })
  let lastCode = ''
  child.stderr.on('data', (b) => {
    lastCode = b.toString().match(/PGRST\d{3}/)?.[0] || lastCode
  })
  const ended = once(child, 'exit')
  const original = globalThis.fetch
  try {
    let ready = false
    for (let i = 0; i < 100 && child.exitCode == null; i++) {
      const r = await original(base + '/categories?select=id&limit=1', {
        signal: AbortSignal.timeout(1500),
      }).catch(() => null)
      if (r?.ok) {
        ready = true
        break
      }
      await pause(150)
    }
    assert.ok(ready, 'PostgREST unavailable ' + lastCode)
    const localKey = 'sb_secret_' + randomBytes(24).toString('hex')
    Object.assign(env, {
      CATALOG_URL: 'https://catalog.invalid',
      CATALOG_PUBLISHABLE_KEY: 'sb_publishable_fixture',
      SUPABASE_SECRET_KEY: localKey,
      VERCEL: '0',
      AI_RPM: '30',
      AI_RPD: '50',
      AI_TPM: '120000',
      AI_RESERVE_PERCENT: '10',
    })
    const statuses = []
    globalThis.fetch = async (input, opts) => {
      const u = new URL(input)
      if (u.origin === 'https://catalog.invalid' && u.pathname.startsWith('/rest/v1/')) {
        const headers = new Headers(opts.headers)
        if (headers.get('apikey') === localKey) {
          assert.equal(u.pathname, '/rest/v1/rpc/ai_guard')
          headers.set('Authorization', 'Bearer ' + token)
        } else headers.delete('Authorization')
        headers.delete('apikey')
        const r = await original(base + u.pathname.slice(8) + u.search, {
          ...opts,
          headers,
          redirect: 'error',
        })
        if (!r.ok)
          console.log(
            'Local REST',
            u.pathname,
            r.status,
            (
              await r
                .clone()
                .json()
                .catch(() => ({}))
            ).code,
          )
        return r
      }
      if (
        !live ||
        statuses.length >= 3 ||
        u.origin !== 'https://generativelanguage.googleapis.com' ||
        !u.pathname.startsWith('/v1beta/models/gemini-3.5-flash-lite:')
      )
        throw Error('Unexpected network request')
      const r = await original(u, { ...opts, redirect: 'error' })
      statuses.push(r.status)
      console.log('Gemini HTTP', r.status)
      return r
    }
    const blocked = await original(base + '/rpc/ai_guard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"p":{"op":"entry"}}',
    })
    assert.ok([401, 403, 404].includes(blocked.status))
    const signal = AbortSignal.timeout(20000)
    const req = (ip) => ({ headers: {}, socket: { remoteAddress: ip }, method: 'POST' })
    const gates = await Promise.allSettled(
      Array.from({ length: 6 }, () => admission(req('192.0.2.9'), signal, serverCatalog)),
    )
    assert.equal(gates.filter((x) => x.status === 'fulfilled').length, 1)
    assert.equal(gates.filter((x) => x.reason?.message === 'RATE_LIMIT_EXCEEDED').length, 5)
    const guard = gates.find((x) => x.status === 'fulfilled').value
    const db = serverCatalog(undefined, signal)
    const ref = await references(db, guard.revision)
    const category = ref.categories.find((x) => x.slug === 'arabic')
    assert.ok(category)
    const courses = await candidates(db, ref, { category: String(category.id) }, null, guard)
    assert.ok(courses.length >= 2 && courses.length <= 8)
    console.log(
      'PASS PostgREST',
      blocked.status,
      'anonymous guard denied, 6 concurrent requests, Arabic courses',
      courses.length,
    )
    if (!live) return
    env.GEMINI_API_KEY = parseEnv(readFileSync('.env', 'utf8')).GEMINI_API_KEY?.trim() || ''
    assert.ok(env.GEMINI_API_KEY)
    const run = async (body, ip) => {
      const events = []
      const res = {
        status(n) {
          this.code = n
          return this
        },
        setHeader() {},
        json(x) {
          events.push(x)
        },
        write(line) {
          this.headersSent = true
          events.push(JSON.parse(line))
        },
        end(line) {
          if (line) this.write(line)
        },
      }
      await handler({ ...req(ip), body }, res)
      console.log(
        body.task,
        res.code || 200,
        'items',
        events.filter((x) => x.item).length,
        'chunks',
        events.filter((x) => x.progress).length,
      )
      assert.ok(events.at(-1)?.done)
      return events.filter((x) => x.item).map((x) => x.item.id)
    }
    const ids = await run({ task: 'search', text: 'Найди курсы арабского языка', lang: 'ru' }, '192.0.2.10')
    assert.ok(ids.length >= 2)
    const prefs = { max: '600000', subject: 'Арабский', period: 'month', format: '', age: '', schedule: '' }
    const compared = await run(
      { task: 'compare', ids: ids.slice(0, 2), prefs, distances: [null, null] },
      '192.0.2.11',
    )
    assert.deepEqual(compared, ids.slice(0, 2))
    assert.deepEqual(statuses, [200, 200, 200])
    const { rows } = await query(
      "select count(*)::int n,sum(input_tokens) as input,sum(output_tokens) as output from cc.ai_events where settled and stage in ('filters','analysis') and input_tokens>11",
    )
    assert.equal(rows[0].n, 3)
    console.log('PASS settled', rows[0])
  } finally {
    globalThis.fetch = original
    if (child.exitCode == null) child.kill()
    await ended
  }
}
