// Run against the isolated PostgreSQL harness only. No cloud credentials or customer data.
import { platform } from '../tests/platform.js'
import { sql } from '../tests/database.js'
import { readdirSync, writeFileSync } from 'node:fs'
import { argv } from 'node:process'
let close
const { db } = await platform(
  {
    after: (fn) => {
      close = fn
    },
  },
  readdirSync('migrations')
    .filter((p) => p.endsWith('.sql') && p > '012_z' && p < '028')
    .sort()
    .map((p) => p.slice(0, -4)),
)
try {
  await db.exec(await sql('cleanup_test'))
  await db.exec('create role service_role')
  await db.exec(await sql('tests/directory-baseline'))
  await db.exec(
    "update categories set publication='published' where slug not in ('driving','programming'); update districts set publication='published'",
  )
  for (const name of readdirSync('migrations')
    .filter((p) => p.endsWith('.sql') && p >= '028')
    .sort()) {
    console.log(name)
    try {
      await db.exec(await sql('migrations/' + name.slice(0, -4)))
    } catch (err) {
      console.error(err.message, err.where, err.detail)
      throw Error(name)
    }
  }
  const query = async (s) => (await db.query(s)).rows
  console.log(await query('select status,count(*) from center_leads group by status'))
  await db.exec('set role anon')
  console.log(await query('select count(*) schools, count(distinct id) ids, count(distinct (region,district,school_number)) unique_schools, count(distinct region) regions from school_registry'))
  console.log(
    await query(`select (select count(*) from centers) centers,(select count(*) from branches) branches,
 (select count(*) from courses) courses,(select count(*) from categories where parent_id is null) roots,
 (select count(*) from categories where parent_id is not null) children,
 (select count(*) from centers where logo is not null) logos,
 (select count(distinct center_id) from courses where price_status='confirmed' and price_source is not null and price_checked_at is not null and price_min is not null) priced,
 (select count(distinct center_id) from branches where rating is not null and rating_count>0 and rating_source is not null and rating_checked_at is not null) rated,
 (select count(*) from branches where lat is not null and lon is not null) mapped,
 (select count(*) from courses where branch_id is not null) linked,
 (select count(*) from training_areas()) admissions,(select count(*) from course_sites) connections,
 (select count(*) from directory_sources()) sources`),
  )
  const areas = await query('select * from training_areas()')
  const categories = await query('select id,name,parent_id,slug,translations from categories order by name')
  const courses = await query(
    'select id,category_id,branch_id,center_id,title,description,price_min,price_max,payment_period,price_currency,price_status,price_source,price_checked_at from courses',
  )
  const branches = await query('select id,city,center_id,address,district_id,source_url from branches')
  const area = new Map(areas.map((a) => [a.center_id, a.locality]))
  const branch = new Map(branches.map((b) => [b.id, b]))
  const sites = new Map(
    (await query('select * from course_locations()')).map((r) => [
      r.id,
      r.locations.map((b) => branch.get(b.id)?.city),
    ]),
  )
  const columns = [...new Set([...areas.map((a) => a.locality), ...branches.map((b) => b.city)])].sort()
  const matrix = [
    ['Группа', 'Направление', 'Всего программ', 'Без привязки к филиалу', 'Без территории', ...columns],
  ]
  for (const c of categories) {
    const programs = courses.filter((x) => x.category_id === c.id)
    let root = c
    while (root.parent_id) root = categories.find((x) => x.id === root.parent_id)
    const places = programs.map(
      (x) => sites.get(x.id) || [branch.get(x.branch_id)?.city || area.get(x.center_id)],
    )
    matrix.push([
      root.name,
      c.name,
      programs.length,
      programs.filter((x) => !x.branch_id && !sites.has(x.id)).length,
      places.filter((p) => !p[0]).length,
      ...columns.map((city) => places.filter((p) => p.includes(city)).length),
    ])
  }
  writeFileSync('COVERAGE_RU.csv', '\ufeff' + matrix.map((r) => r.join(';')).join('\n') + '\n')
  console.log({ territories: columns.length, empty: matrix.slice(1).filter((r) => !r[2]).length })
  if (argv.includes('--browser')) {
    const centers = await query('select id,name,website,logo,verification from centers')
    for (const c of centers) c.branches = branches.filter((b) => b.center_id === c.id)
    const data = {
      centers,
      courses,
      categories,
      districts: await query('select id,name,city from districts'),
      training_areas: areas,
      course_locations: await query('select * from course_locations()'),
      directory_sources: await query('select * from directory_sources()'),
    }
    writeFileSync('directory-browser.local', JSON.stringify(data))
  }
} finally {
  await close()
}
