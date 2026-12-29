import {existsSync, readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {setTimeout as pause} from 'node:timers/promises'
const folder = 'school-cache.local/'
mkdirSync(folder, {recursive:true})
async function get(id, schools=false) {
  if(!/^\d+$/.test(id)) throw Error('Invalid authority ID')
  const file = folder + (schools?'s':'d') + id + '.json'
  if(existsSync(file)) return JSON.parse(readFileSync(file))
  const url='https://oo.uzedu.uz/List/'+(schools?'MaktabList?TumanID=':'TumanList?vilID=')+id
  for(let attempt=1;attempt<=3;attempt++) {
    try {
      await pause(250*attempt)
      const res=await fetch(url,{signal:AbortSignal.timeout(15000)})
      if(!res.ok) throw Error(String(res.status))
      const rows=(await res.json()).filter(x=>Number(x.Value)>0).map(x=>[String(x.Value),x.Text.trim()])
      writeFileSync(file,JSON.stringify(rows))
      return rows
    } catch(e) {
      if(attempt===3) throw Error(url+' '+(e.cause?.message||e.message))
      await pause(attempt*3000)
    }
  }
}
const regions=(await get('2')).filter(([,name])=>!name.startsWith('Xalqaro'))
for(const [id,name] of regions){
  const districts=await get(id)
  let n=0
  async function worker(){
    while(districts.length){
      const [district]=districts.shift()
      const rows=await get(district,true)
      n+=rows.length
    }
  }
  await Promise.all([worker(),worker()])
  console.log(name,n)
}
