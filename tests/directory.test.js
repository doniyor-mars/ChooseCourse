import test from 'node:test'
import assert from 'node:assert/strict'
import {sql} from './database.js'
import {platform} from './platform.js'
import {readdirSync} from 'node:fs'
test('Full chain, directory, verified offers, source grants and moderation',async t=>{
 const {db,login}=await platform(t,readdirSync('migrations').filter(p=>p.endsWith('.sql')&&p>'012_z'&&p<'028').sort().map(p=>p.slice(0,-4)))
 await db.exec(await sql('cleanup_test'))
 await db.exec("update categories set publication='published';update districts set publication='published'")
 for(const name of ['028_directory','029_it_directory','030_official_programs'])await db.exec(await sql('migrations/'+name))
 await db.exec('set role anon')
 const count=async sql=>(await db.query('select count(*)::int as n from '+sql)).rows[0].n
 assert.equal(await count("territories where kind='region'"),14)
 assert.equal(await count("categories where translations ? 'uz' and translations ? 'en'"),152)
 assert.equal(await count("centers where verified_on is not null"),26)
 assert.equal(await count("courses where program_source is not null"),63)
 assert.equal(await count("branches where source_url is not null"),58)
 assert.ok(await count("directory_sources()")>=147)
 await assert.rejects(db.exec("select * from center_leads"),/permission/)
 await login(3)
 await db.exec("insert into center_leads(name,locality,source_url) values('New School','Town','https://example.org')")
 await assert.rejects(db.exec("insert into center_leads(name,locality,source_url,status) values('Fake','Town','https://example.org','verified')"),/row-level/)
 assert.equal(await count('center_leads'),0)
 await login(0)
 assert.ok(await count('center_leads')>=220)
})
