// Read-only. Run node --env-file=.env scripts/research.mjs [category slug] [city] [district]
// Optional --branches=path.json is a manually checked [{name,city,address,source}] list.
import {argv} from 'node:process'
import {readFileSync,writeFileSync} from 'node:fs'
import Papa from 'papaparse'
import {serverCatalog} from '../server/catalog.js'
import {categoryTree,normalize} from '../src/lib/catalog.js'
const db=serverCatalog()
async function rows(table,fields){
 const all=[]
 for(;;){
  const {data,error}=await db.from(table).select(fields).order('id').range(all.length,all.length+499)
  if(error)throw Error(table+' '+error.code)
  all.push(...data)
  if(data.length<500)return all
 }
}
const [centers,branches,courses,categories,districts]=await Promise.all([
 rows('centers','id,name,phone,website,logo,description,official_source,verified_on'),
 rows('branches','id,center_id,city,address,phone,hours,district_id,lat,lon,source_url'),
 rows('courses','id,center_id,title,category_id,price_min,price_max,price_source,price_checked_at,program_source'),
 rows('categories','id,name,slug,parent_id,translations'),
 rows('districts','id,name,city')
])
const tree=categoryTree(categories)
const [topic='',city='',district='']=argv.slice(2).filter(v=>!v.startsWith('--'))
const file=argv.find(a=>a.startsWith('--branches='))?.slice(11)
const discovered=file?JSON.parse(readFileSync(file,'utf8')):[]
const clean=v=>normalize(v||'').replace(/[^\p{L}0-9]/gu,'')
const same=(x,y)=>!!clean(x)&&clean(x)===clean(y)
const stale=d=>!d||!(Date.parse(d)>=Date.now()-90*86400000)
const report=[],catalog=[],programs=[],gaps=[]
const search=(...terms)=>'https://www.google.com/search?q='+encodeURIComponent(terms.filter(Boolean).join(' '))
function save(file,items){
 if(items.length)writeFileSync(file,'\ufeff'+Papa.unparse(items,{escapeFormulae:true}))
}
for(const [id,path] of tree){
 const c=path.at(-1)
 if(topic&&topic!==c.slug)continue
 const names=[c.name,c.translations?.uz?.name,c.translations?.en?.name]
 const matches=courses.filter(x=>tree.get(x.category_id)?.some(k=>k.id===id))
 const area=[city||'Uzbekistan',district]
 gaps.push({category:c.slug,ru:names[0],uz:names[1],en:names[2],nationalCourses:matches.length,
  searchRU:search(names[0],...area,'курсы контакты цены'),searchUZ:search(names[1],...area,'kurslari manzil narxi'),searchEN:search(names[2],...area,'school courses branches')})
}
if(!gaps.length)throw Error('Unknown category slug')
for(const z of centers){
 const all=branches.filter(b=>b.center_id===z.id)
 const local=all.filter(b=>(!city||same(city,b.city))&&(!district||districts.some(d=>d.id===b.district_id&&d.city===b.city&&same(d.name,district))))
 if((city||district)&&!local.length)continue
 const list=courses.filter(c=>c.center_id===z.id&&(!topic||tree.get(c.category_id)?.some(k=>k.slug===topic)))
 if(topic&&!list.length)continue
 const source=z.official_source||z.website
 const duplicate=centers.filter(y=>y!==z&&(same(y.name,z.name)||same(y.phone,z.phone)||same(y.website,z.website))).map(y=>y.name)
 let logo=z.logo?'review':'missing'
 if(z.logo){
  try{
   const u=new URL(z.logo)
   if(u.origin===new URL(db.supabaseUrl).origin&&u.pathname.startsWith('/storage/v1/object/public/center-media/')){
    const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(7000)})
    const bytes=new Uint8Array(await r.arrayBuffer())
    logo=r.ok&&r.headers.get('content-type')==='image/webp'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP'?'ok':'invalid'
   }
  }catch{logo='unavailable'}
 }
 report.push({name:z.name,source,checked:z.verified_on,recheck:stale(z.verified_on),branches:all.length,programs:list.length,
  missing:['description','website','phone','logo'].filter(k=>!z[k]).join(', '),logo,logoURL:z.logo,
  pricesMissing:list.filter(c=>c.price_min==null&&c.price_max==null).length,
  pricesToCheck:list.filter(c=>(c.price_min!=null||c.price_max!=null)&&(!c.price_source||stale(c.price_checked_at))).length,
  duplicates:duplicate.join(' | '),lookup:search(z.name,city,district,'filiallar контакты адреса')})
 for(const b of local)catalog.push({name:z.name,city:b.city,district:districts.find(d=>d.id===b.district_id&&d.city===b.city)?.name,address:b.address,
   duplicate:all.some(y=>b!==y&&same(b.city,y.city)&&same(b.address,y.address)),source:b.source_url||source,
   missing:['lat','lon','phone','hours','district_id','source_url'].filter(k=>b[k]==null).join(', ')})
 for(const c of list)programs.push({name:z.name,title:c.title,category:tree.get(c.category_id)?.at(-1)?.slug,source:c.program_source||c.price_source||source,
 priceSource:c.price_source,checked:c.price_checked_at,recheck:stale(c.price_checked_at)||!c.price_source})
}
save('RESEARCH_CENTERS.csv',report)
save('RESEARCH_BRANCHES.csv',catalog)
save('RESEARCH_PROGRAMS.csv',programs)
save('RESEARCH_CATEGORIES.csv',gaps)
console.log({centers:report.length,branches:catalog.length,courses:programs.length,categories:gaps.length})
for(const d of discovered){
 const ids=centers.filter(z=>same(d.name,z.name)).map(z=>z.id)
 if(!branches.some(b=>ids.includes(b.center_id)&&same(b.address,d.address)&&same(b.city,d.city)))console.log('Review',d)
}
