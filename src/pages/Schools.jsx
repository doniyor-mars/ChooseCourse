import { Link, useSearchParams } from 'react-router-dom'
import { language, tr } from '../i18n'
import registry from '../schools.json'
import './schools.css'

const labels = {
  ru:['Школы','Все регионы','Все районы','Номер школы или район','Источник','Назад','Далее'],
  en:['Schools','All regions','All districts','School number or district','Source','Previous','Next'],
  uz:['Maktablar','Barcha hududlar','Barcha tumanlar','Maktab raqami yoki tuman','Manba','Orqaga','Keyingi']
}[language]
const clean = s => s.toLowerCase().replace(/[‘’ʻʼ`']/g,'').replace(/[^\p{L}\d]+/gu,' ').trim()
const regions = [...new Set(registry.map(row=>row[0]))]
const schools = registry.flatMap(([region,district,area,rows])=>rows.map(([id,no,name])=>({
  id,no,name,region,district,area,words:clean([region,district,name].join(' '))
})))
const size=24

export default function Schools(){
  const [params,set] = useSearchParams()
  const region=params.get('region')||''
  const district=params.get('district')||''
  const q=params.get('q')||''
  const terms=clean(q).split(' ').filter(t=>!['школа','school','maktab'].includes(t))
  const areas=registry.filter(([r])=>!region||r===region)
  const matches=schools.filter(s=>(!region||s.region===region)&&(!district||String(s.area)===district)
    && terms.every(t=>/^\d+$/.test(t)?s.no===Number(t):s.words.includes(t)))
  const pages=Math.ceil(matches.length/size)
  const page=Math.max(1,Math.min(pages,parseInt(params.get('page'),10)||1))
  function update(field,value){
    const next=new URLSearchParams(params)
    next.delete('page')
    if(field==='region')next.delete('district')
    if(value)next.set(field,value)
    else next.delete(field)
    set(next,{replace:field!=='page',preventScrollReset:true})
    if(field==='page') window.scrollTo(0,0)
  }
  return <main className="stack centers-page registry">
    <div className="row"><Link className="action" to="/centers">← {tr('Центры')}</Link><h1>{labels[0]}</h1></div>
    <div className="registry-controls">
      <input type="search" aria-label={labels[3]} placeholder={labels[3]} value={q} onChange={e=>update('q',e.target.value)}/>
      <select aria-label={labels[1]} value={region} onChange={e=>update('region',e.target.value)}>
        <option value="">{labels[1]}</option>
        {regions.map(r=><option key={r}>{r}</option>)}
      </select>
      <select aria-label={labels[2]} value={district} onChange={e=>update('district',e.target.value)}>
        <option value="">{labels[2]}</option>
        {areas.map(([r,d,id])=><option key={id} value={id}>{d}{!region?' · '+r:''}</option>)}
      </select>
    </div>
    <div className="row"><span role="status">{labels[0]} · {matches.length}</span>
      {(q||region||district)&&<Link className="action" to="?view=schools">{tr('Сбросить')}</Link>}</div>
    {!matches.length&&tr('Нет данных')}
    <div className="tiles registry-list">
      {matches.slice((page-1)*size,page*size).map(s=><article className="panel stack" key={s.id}>
        <small>{s.region} · {s.district}</small>
        <h2>{s.name}</h2>
        <a href={'https://oo.uzedu.uz/List/MaktabList?TumanID='+s.area} target="_blank" rel="noreferrer">{labels[4]} · UZEDU #{s.id} ↗</a>
      </article>)}
    </div>
    {pages>1&&<div className="row">
      <button className="action" disabled={page===1} onClick={()=>update('page',page-1)}>{labels[5]}</button>
      {page} / {pages}
      <button className="action" disabled={page===pages} onClick={()=>update('page',page+1)}>{labels[6]}</button>
    </div>}
  </main>
}
