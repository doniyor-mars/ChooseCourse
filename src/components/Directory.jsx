import {useState} from 'react'
import {Link} from 'react-router-dom'
import {tr} from '../i18n'
import {normalize} from '../lib/catalog'
import {CompareButton} from './Save'
import {price} from '../lib/places'
import { BrandLink, BrandImage } from './Brand'
export function Mark({center}){
 return <span className="cc-mark" aria-hidden="true"><BrandImage center={center}/></span>
}
export function Categories({tree,choose,selected}){
 const [search,write]=useState('')
 const groups=new Map()
 for(const path of tree?.values()||[]){
  const root=path[0]
  if(!groups.has(root))groups.set(root,[])
  if(path.some(c=>normalize([c.name,c.originalName,...Object.values(c.translations||{}).map(x=>x.name)].join(' ')).includes(normalize(search))))groups.get(root).push(path)
 }
 return <><input type="search" className="subject-find" aria-label={tr('Поиск по категориям')} placeholder={tr('Поиск по категориям')} value={search} onChange={e=>write(e.target.value)}/>
 {![...groups.values()].some(paths=>paths.length)&&<p role="status">{tr('Нет данных')}</p>}
 <div className="subject-menu" key={search}>{[...groups].filter(([,paths])=>paths.length).map(([root,paths])=><details key={root.id} open={Boolean(search)||tree.size<30||paths.some(p=>String(p.at(-1).id)===selected)}>
 <summary>{root.name}<small>{paths.length}</small></summary>
 {paths.map(p=>{const c=p.at(-1)
 return <button key={c.id} aria-pressed={selected===String(c.id)} aria-label={p.map(x=>x.name).join(' › ')} onClick={()=>{choose(c.id);write('')}}>{p.length===1?tr('Все категории')+' · '+c.name:p.slice(1).map(x=>x.name).join(' › ')}</button>})}
 </details>)}</div></>
}
export function Groups({rows,mode}){
 const [limit,more]=useState(16)
 const groups=new Map()
 for(const c of rows){
  for(const b of mode==='branch'?c.branches:[null]){
   const key=b?.id||c.center_id
   if(!groups.has(key))groups.set(key,{b,center:c.centers,rows:[]})
   groups.get(key).rows.push(c)
  }
 }
 return <div className="stack"><strong>{mode==='branch'?tr('Филиалы'):tr('Центры')} · {groups.size}</strong>
 {[...groups].slice(0,limit).map(([key,{b,center,rows}])=><section key={key} className="panel stack">
 <div className="row"><Mark center={center}/><BrandLink to={b?'/branch/'+key:'/centers/'+key}>{center.name} {b&&' · '+[b.city,b.address].filter(Boolean).join(', ')}</BrandLink><CompareButton id={mode+':'+key}/></div>
 {rows.filter(c=>!b||c.branch_id===b.id||c.sites?.some(s=>s.id===b.id)).map(c=><Link key={c.id} to={'/course/'+c.id}>{c.title} · {price(c)}</Link>)}
 {b&&rows.some(c=>!c.branch_id&&!c.sites)&&<small>{tr('Уточните наличие программы в филиале')}</small>}</section>)}{limit<groups.size&&<button className="action" onClick={()=>more(limit+16)}>{tr('Показать ещё')}</button>}</div>
}
