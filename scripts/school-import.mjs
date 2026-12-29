import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const cache=id=>read('school-cache.local/'+id+'.json')
const ids=new Set(), groups=new Map(), districts=[]
const centers=read('directory-browser.local').centers
assert(centers.length>=600)
const normalize=s=>s.toLowerCase().replace(/[^\p{L}\d]/gu,'')
const known=new Set(centers.map(x=>normalize(x.name)))
let candidates=0
for(const [regionId,region] of cache('d2').filter(([,r])=>!r.startsWith('Xalqaro'))){
  for(const [districtId,district] of cache('d'+regionId)){
    const entries=[]
    for(const [id,raw] of cache('s'+districtId)){
      assert(!ids.has(id))
      ids.add(id)
      const name=raw.replace(/\s+/g,' ').replace(/^(\d+) *[-–] */,'$1-')
      const number=Number(name.match(/^(\d+)[–. -]/)?.[1])
      if(!number || number>500 || !/maktab|umum|idum/i.test(name) ||
        /kasb|filial|test|musiqa|san.at|sport|bog.ch|internat|kollej|litsey|tajriba|xususiy|nodavlat/i.test(name) ||
        known.has(normalize(name)))continue
      const key=normalize(region+' '+district)+'/'+number
      candidates++
      groups.set(key,(groups.get(key)||0)+1)
      entries.push({key,row:[Number(id),number,name]})
    }
    districts.push([region,district,Number(districtId),entries])
  }
}
const data=districts.map(([r,d,id,a])=>[r,d,id,a.filter(x=>groups.get(x.key)===1).map(x=>x.row).sort((a,b)=>a[1]-b[1])]).filter(x=>x[3].length)
const count=data.reduce((n,x)=>n+x[3].length,0)
console.log({raw:ids.size,candidates,ambiguous:candidates-count,count,districts:data.length,regions:new Set(data.map(x=>x[0])).size})
assert(count>=9400)
const json=JSON.stringify(data)
assert(!json.includes('$registry$'))
const header=readFileSync('migrations/043_atlas.sql','utf8').split('end $$;')[0].replace("version='043'","version='044'").replace("version='042'","version='043'")
assert(header.length<800)
const template=readFileSync('scripts/schools.sql.in','utf8')
writeFileSync('migrations/044_schools.sql',header+'end $$;\n'+template.replace('REGISTRY_JSON',()=>json).replace('EXPECTED_COUNT',String(count)))
writeFileSync('src/schools.json',json+'\n')
