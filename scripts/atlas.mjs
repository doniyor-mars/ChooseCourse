// Read only. Import via 043_atlas.sql in SQL Editor, never via independent REST writes.
import {env} from 'node:process'
import {readFileSync} from 'node:fs'
import {createClient} from '@supabase/supabase-js'
import assert from 'node:assert/strict'

const sql=readFileSync(new URL('../migrations/043_atlas.sql',import.meta.url),'utf8')
const list=JSON.parse(sql.split('$atlas$')[1])
assert.deepEqual(list,JSON.parse(readFileSync(new URL('./atlas-2026.json',import.meta.url))))
const tables={centers:'id,name,phone,website,telegram,instagram,official_source,publication,verification',branches:'id,center_id,city,address,phone,source_url,publication',courses:'id,center_id,title,program_source,category_id,publication',categories:'id,slug,publication',districts:'id,city,name'}
async function snapshot(client){
 const result={}
 for(const [table,fields] of Object.entries(tables)){
  const rows=result[table]=[]
  for(;;){
   const {data,error}=await client.from(table).select(fields).order('id').range(rows.length,rows.length+499)
   if(error)throw Error(table+' '+error.code)
   rows.push(...data)
   if(data.length<500)break
  }
 }
 return result
}
const schoolPlan='https://lyceum.wiut.uz/images/documents/KVOTA-2026-AL.pdf'

const clean=s=>String(s||'').normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\d]/gu,'')
const phone=s=>String(s||'').replace(/\D/g,'').slice(-9)
const host=s=>{try{return new URL(s).hostname.replace(/^www\./,'')}catch{return ''}}
const address=s=>clean(String(s||'').replace(/ул\.|улица|проспект|ko.chasi/gi,''))
const counts=d=>Object.fromEntries(Object.entries(d).map(([k,v])=>[k,v.length]))
const config={auth:{persistSession:false,autoRefreshToken:false}}
for(const key of [env.SUPABASE_SERVICE_ROLE_KEY,env.VITE_SUPABASE_ANON_KEY]){
 const data=await snapshot(createClient(env.VITE_SUPABASE_URL,key,config))
 console.log('Numbered school review',data.centers.filter(c=>/\d/.test(c.name)&&/школ|мактаб|school|maktab|idum/i.test(c.name)).map(c=>c.name))
 const missing={centers:0,branches:0,courses:0}
 const names=new Set()
 for(const z of list){
  const name=clean(z.name)
  assert(name&&!names.has(name))
  names.add(name)
  const matches=data.centers.filter(c=>clean(c.name)===name||
    (z.phone&&phone(c.phone)===phone(z.phone))||
    (z.source&&[c.website,c.official_source,c.instagram,c.telegram].some(url=>host(url)===host(z.source))))
  const [c]=matches
  assert(matches.length<=1&&(!c||c.name===z.name),'review center '+z.name)
  if(z.existing)assert(c)
  if(!c)missing.centers++
  if(c&&!z.existing)assert.equal(c.official_source,z.source||schoolPlan)
  if(z.branch){
    const [city,street,district,url= z.source,tel=z.phone]=z.branch
    assert(!district||data.districts.some(d=>d.city===city&&d.name===district))
    const points=data.branches.filter(b=>(b.city===city&&address(b.address)===address(street))||(tel&&phone(b.phone)===phone(tel)))
    assert(points.length<=1&&points.every(b=>b.center_id===c?.id && b.source_url===url),'review point '+street)
    if(!points.length)missing.branches++
  }
  assert.equal(new Set(z.programs.map(p=>clean(p[1]))).size,z.programs.length)
  for(const [slug,title] of z.programs){
    const cat=data.categories.find(k=>k.slug===slug&&k.publication==='published')
    assert(cat,slug)
    const found=data.courses.filter(p=>p.center_id===c?.id&&clean(p.title)===clean(title))
    assert(found.length<=1&&found.every(p=>p.category_id===cat.id&&p.program_source===(z.source||schoolPlan)),title)
    if(!found.length)missing.courses++
  }
 }
 console.log(key===env.VITE_SUPABASE_ANON_KEY?'Public':'All',counts(data),'Missing:',missing)
}
