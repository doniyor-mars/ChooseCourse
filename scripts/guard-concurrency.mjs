// Run only against a new disposable PostgreSQL cluster. No project secrets or external DB URLs.
import { initializePlatform } from '../tests/platform.js'
import { sql } from '../tests/database.js'
import { randomBytes } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { argv } from 'node:process'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdtempSync, writeFileSync, readdirSync, existsSync, unlinkSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { setTimeout as pause } from 'node:timers/promises'
import assert from 'node:assert/strict'

const tools = resolve(argv[2])
const { Client } = createRequire(join(tools, 'package.json'))('pg')
const bin = join(tools, 'node_modules', '@embedded-postgres', 'windows-x64', 'native', 'bin')
const host = '127.0.0.1'
const probe = createServer()
await new Promise((ok, fail) => probe.once('error', fail).listen(0, host, ok))
const port = probe.address().port
await new Promise((ok) => probe.close(ok))
const root = mkdtempSync(join(tmpdir(), 'choosecourse-db-'))
const data = join(root, 'data'),
  pw = join(root, 'pw')
const config = {
  host,
  port,
  database: 'postgres',
  user: 'cc_test',
  password: randomBytes(32).toString('hex'),
  ssl: false,
  connectionTimeoutMillis: 6000,
}
const clients = []
const run = (cmd, args) =>
  execFileSync(join(bin, cmd + '.exe'), args, {
    windowsHide: true,
    stdio: 'ignore',
    timeout: 60000,
    cwd: root,
    encoding: 'utf8',
  })
let started = false
try {
  writeFileSync(pw, config.password + '\n', { flag: 'wx', mode: 0o600 })
  run('initdb', [
    '-D',
    data,
    '-U',
    config.user,
    '--pwfile=' + pw,
    '--auth=scram-sha-256',
    '--encoding=UTF8',
    '--locale=C',
  ])
  unlinkSync(pw)
  run('pg_ctl', [
    '-D',
    data,
    '-l',
    join(root, 'postgres.log'),
    '-o',
    '-h ' + host + ' -p ' + port,
    '-w',
    'start',
  ])
  started = true
  const connect = async () => {
    const client = new Client(config)
    clients.push(client)
    await client.connect()
    return client
  }
  const admin = await connect()
  const query = (...args) => admin.query(...args)
  const row = async (q) => (await query(q)).rows[0]
  assert.equal(resolve((await row('show data_directory')).data_directory), resolve(data))
  console.log('Postgres', (await row('show server_version')).server_version)
  await query(await sql('schema'))
  await query(await sql('seed_test'))
  const files = readdirSync('migrations')
    .filter((n) => n.endsWith('.sql') && n > '012_z')
    .sort()
    .map((n) => n.slice(0, -4))
  await initializePlatform(
    { exec: query, query },
    files.filter((n) => n < '028'),
  )
  await query(await sql('cleanup_test'))
  await query(await sql('tests/directory-baseline'))
  await query(
    "create role service_role;update categories set publication='published';update districts set publication='published'",
  )
  for (const name of files.filter((n) => n >= '028')) await query(await sql('migrations/' + name))
  await query('set role anon')
  console.log(
    'local fixture',
    await row(
      "select (select count(*) from courses) courses, (select count(*) from ai_candidates('{}')) page",
    ),
  )
  await assert.rejects(query("select ai_guard('{}')"), (e) => e.code === '42501')
  await query('reset role')
  const peers = await Promise.all(Array.from({ length: 16 }, connect))
  assert.equal(new Set(peers.map((c) => c.processID)).size, 16)
  await Promise.all(peers.map((c) => c.query('set role service_role')))
  const race = (fn) =>
    Promise.all(
      peers.map(
        async (c, i) =>
          (await c.query('select ai_guard($1::jsonb) result', [JSON.stringify(fn(i))])).rows[0].result,
      ),
    )
  const entry = { op: 'entry', account: 'same', ipLimit: 10, userLimit: 3 }
  const logins = await race((i) => ({ ...entry, ip: 'ip' + i }))
  assert.equal(logins.filter((r) => r.revision).length, 3)
  const guests = await race((i) => ({ ...entry, ip: 'shared', account: 'different' + i }))
  assert.equal(guests.filter((r) => r.revision).length, 1)
  const reserve = { op: 'reserve', stage: 'analysis', rpm: 8, rpd: 10, tpm: 500, input: 60, output: 40 }
  const first = await race(() => reserve)
  const accepted = first.filter((r) => r.ticket)
  assert.equal(accepted.length, 5)
  await race(() => ({ op: 'settle', ticket: accepted[0].ticket, input: 11, output: 9 }))
  const second = await race(() => ({ ...reserve, input: 40 }))
  assert.equal(second.filter((r) => r.ticket).length, 1)
  const third = await race(() => ({ ...reserve, tpm: 10000 }))
  assert.equal(third.filter((r) => r.ticket).length, 2)
  const fourth = await race(() => ({ ...reserve, tpm: 10000, rpm: 100 }))
  assert.equal(fourth.filter((r) => r.ticket).length, 2)
  assert.equal((await row("select count(*)::int n from cc.ai_events where stage='analysis'")).n, 10)
  console.log('PASS: 16 independent connections, user, IP, TPM, concurrent settlement, RPM, RPD')
  if (argv.includes('--rest')) {
    const { verifyRest } = await import('./guard-rest.mjs')
    await verifyRest({ tools, config, query, live: argv.includes('--live-gemini') })
  }
} finally {
  await Promise.allSettled(clients.map((c) => c.end()))
  if (started) run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop'])
  assert.ok(dirname(root) === resolve(tmpdir()) && root.startsWith(join(tmpdir(), 'choosecourse-db-')))
  assert.ok(!existsSync(join(data,'postmaster.pid')), 'Refusing to clean a running cluster')
  // Windows may keep handles open briefly after pg_ctl reports shutdown.
  for (let attempt = 0; ; attempt++) {
    try {
      await rm(root, { recursive: true, force: true, maxRetries: 3 })
      break
    } catch (error) {
      if (attempt >= 5 || !['EBUSY','EPERM','ENOTEMPTY'].includes(error.code)) throw error
      await pause(500 * (attempt + 1))
    }
  }
}
