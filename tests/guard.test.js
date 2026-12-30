import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { platform } from './platform.js'
import { sql } from './database.js'
test('034 guard permissions, atomic admission, budgets and revision', async (t) => {
  const files = readdirSync('migrations')
    .filter((n) => n.endsWith('.sql') && n > '012_z')
    .sort()
  const { db } = await platform(
    t,
    files.filter((n) => n < '028').map((n) => n.slice(0, -4)),
  )
  await db.exec(await sql('cleanup_test'))
  await db.exec(
    "create role service_role;update categories set publication='published';update districts set publication='published'",
  )
  await db.exec(await sql('tests/directory-baseline'))
  for (const file of files.filter((n) => n >= '028'))
    await db.exec(await sql('migrations/' + file.slice(0, -4)))
  const otp = (verify) => db.query("select reserve_otp(repeat('a',64),repeat('b',64),$1) as wait",[verify]).then(r=>r.rows[0].wait)
  await db.exec("set role anon")
  await assert.rejects(otp(false),/permission denied/)
  await db.exec("reset role; set role service_role")
  assert.equal(await otp(false),0)
  assert.ok(await otp(false)>0)
  for(let i=0;i<5;i++)assert.equal(await otp(true),0)
  assert.ok(await otp(true)>0)
  await db.exec("reset role")
  const imported=await db.query(`select
    (select count(*)::int from centers where provenance->>'batch'='atlas-043') centers,
    (select count(*)::int from branches where provenance->>'batch'='atlas-043') branches,
    (select count(*)::int from courses where provenance->>'batch'='atlas-043') programs,
    (select count(distinct (center_id,lower(title)))::int from courses where provenance->>'batch'='atlas-043') unique_programs,
    (select count(*)::int from courses where provenance->>'batch'='atlas-043' and price_source is not null and price_min is not null) priced`)
  assert.deepEqual(imported.rows[0],{centers:78,branches:9,programs:315,unique_programs:315,priced:11})
  await db.exec('set role anon')
  assert.equal((await db.query("select count(*)::int n from courses where program_source like '%KVOTA-2026-AL.pdf'")).rows[0].n,259)
  await assert.rejects(db.query("select ai_admission('{}')"), /Forbidden/)
  await assert.rejects(db.query('select * from cc.ai_credentials'), /permission/)
  await db.exec('reset role')
  assert.equal((await db.query("select count(*)::int n from pg_policy where polname='cc_goethe_once'")).rows[0].n,0)
  const guard = async (p) =>
    (await db.query('select public.ai_guard($1::jsonb) as result', [JSON.stringify(p)])).rows[0].result
  for (const role of ['anon', 'authenticated']) {
    await db.exec('reset role;set role ' + role)
    const sample = (await db.query("select * from ai_candidates('{}')")).rows
    assert.ok(sample.length > 0 && sample.length <= 80)
    const filtered = async (f) =>
      (await db.query('select item from ai_candidates($1::jsonb)', [JSON.stringify(f)])).rows.map(
        (r) => r.item,
      )
    const { item: first } = sample[0]
    assert.ok(
      (await filtered({ keys: ['center:' + first.center_id] })).every((c) => c.center_id === first.center_id),
    )
    assert.ok((await filtered({ categories: [String(first.category_id)] })).some((c) => c.id === first.id))
    assert.equal((await filtered({ categories: ['-1'] })).length, 0)
    assert.ok((await filtered({ after: first.id })).every((c) => c.id > first.id))
    assert.ok(
      (await filtered({ max: '500000' })).every(
        (c) => c.price_currency === 'UZS' && (c.price_min == null || c.price_min <= 500000),
      ),
    )
    assert.equal(
      (
        await db.query(
          "select * from ai_candidates(jsonb_build_object('keys',jsonb_build_array($1::text)))",
          [sample[0].id],
        )
      ).rows.length,
      1,
    )
    await assert.rejects(guard({ op: 'entry' }), /permission/)
  }
  await db.exec('reset role;set role service_role')
  const entry = { op: 'entry', ip: 'one', account: 'user', ipLimit: 2, userLimit: 1 }
  const { revision } = await guard(entry)
  assert.equal((await guard({ ...entry, account: 'other' })).denied, 'rate')
  assert.equal((await guard({ ...entry, ip: 'other' })).denied, 'rate')
  await db.exec('reset role; update courses set title=title where false;set role service_role')
  assert.ok((await guard({ ...entry, account: null, ip: 'three' })).revision > revision)
  const reserve = { op: 'reserve', stage: 'search', rpm: 3, tpm: 300, rpd: 5, input: 60, output: 40 }
  const batch = await Promise.all(Array.from({ length: 12 }, () => guard(reserve)))
  assert.equal(batch.filter((x) => x.ticket).length, 3)
  assert.equal((await guard({ ...reserve, rpm: 4 })).denied, 'quota')
  await guard({ op: 'settle', ticket: batch.find((x) => x.ticket).ticket, input: 1, output: 2 })
  assert.ok((await guard({ ...reserve, rpm: 4, input: 50 })).ticket)
  assert.equal((await guard({ ...reserve, rpm: 9, tpm: 500, rpd: 4 })).denied, 'quota')
  assert.equal((await guard({ op: 'cooldown', retry: 0 })).retry, 5)
  assert.equal((await guard({ op: 'cooldown', retry: 0 })).retry, 10)
  assert.ok((await guard(reserve)).retry > 0)
})
