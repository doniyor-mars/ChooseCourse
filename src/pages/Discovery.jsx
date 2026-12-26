import {useState} from 'react'
import {Link} from 'react-router-dom'
import {tr} from '../i18n'
import {supabase} from '../lib/supabase'
import {useCatalog,useRows,useAction,result} from '../lib/account'
import {regions,normalize} from '../lib/catalog'
import sources from '../lib/discovery.json'
const blank={name:'',locality:'',source_url:'',evidence:''}
function LeadForm({admin=false,initial=blank,slug}){
 const act=useAction()
 const [values,set]=useState(initial),[busy,wait]=useState(false),[extracted,mark]=useState(false)
 const bind=k=>({value:values[k]||'',onChange:e=>set({...values,[k]:e.target.value})})
 async function parse(){
 wait(true)
 await act(async()=>{
 const {session}=await result(supabase.auth.getSession())
 const r=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({task:'extract',source:values.evidence}),signal:AbortSignal.timeout(30000)})
 if(!r.ok)throw {status:r.status}
 const v=await r.json()
 set({...values,name:v.name||values.name,locality:v.locality||values.locality,evidence:[v.program,v.price,v.hours,values.evidence].filter(Boolean).join('\n').slice(0,2000)})
 mark(true)
 },null)
 wait(false)
 }
 return <form className="panel stack" onSubmit={async e=>{
 e.preventDefault()
 if(busy)return
 wait(true)
 if(await act(()=>result(supabase.from('center_leads').insert({...values,category_slug:slug||null,origin:admin?extracted?'gemini':'manual':'user'})),tr('Отправлено на проверку'))){set(blank);mark(false)}
 wait(false)
 }}>
 <label>{tr('Источник')}<input type="url" required pattern="https://.+" maxLength="600" {...bind('source_url')}/></label>
 <label>{tr('Сведения из открытого источника')}<textarea maxLength="2000" {...bind('evidence')}/></label>
 {admin&&<button className="action" type="button" disabled={busy||values.evidence.length<10} onClick={parse}>{tr('Извлечь данные с Gemini')}</button>}
 <label>{tr('Название')}<input required minLength="2" maxLength="160" {...bind('name')}/></label>
 <label>{tr('Город и адрес')}<input required minLength="2" maxLength="320" {...bind('locality')}/></label>
 <button className="primary" disabled={busy}>{tr('Предложить учебный центр')}</button>
 </form>
}
export function Suggest(){return <main className="stack max-w-xl mx-auto"><h1>{tr('Предложить учебный центр')}</h1><LeadForm/></main>}
export default function Discovery(){
 const {data}=useCatalog()
 const leads=useRows('center_leads'),centers=useRows('centers'),branches=useRows('branches')
 const act=useAction()
 const [region,select]=useState(''),[city,write]=useState(''),[slug,pick]=useState('it'),[url,choose]=useState('')
 const cats=Array.from(data?.tree?.values()||[],p=>p.at(-1))
 const current=cats.find(c=>c.slug===slug)
 const area=regions.find(r=>r.name===region)
 const [district,setDistrict]=useState('')
 const query=[current?.name,city||region||'Uzbekistan',district].filter(Boolean).join(' ')
 const hits=sources.filter(([s])=>s===slug)
 const [timing,when]=useState('due')
 const today=new Date().toISOString().slice(0,10)
 const pending=(leads.data||[]).filter(l=>(timing==='due'?['pending','verified'].includes(l.status)&&l.review_after<=today:timing==='later'?['pending','verified'].includes(l.status)&&l.review_after>today:l.status===timing)&&(!l.category_slug||l.category_slug===slug)&&(!region||l.locality.includes(region)||[...area.cities,...area.districts].some(c=>l.locality.includes(c)))&&normalize(l.locality).includes(normalize(city))&&normalize(l.locality).includes(normalize(district))).sort((a,b)=>a.review_after.localeCompare(b.review_after))
 const update=(id,status)=>act(()=>result(supabase.from('center_leads').update({status,checked_on:new Date().toISOString().slice(0,10),review_after:new Date(Date.now()+30*86400000).toISOString().slice(0,10),...(status==='verified'?{confidence:'verified'}:{})}).eq('id',id)))
 return <div className="stack">
 <div className="row">
 <select aria-label={tr('Категории')} className="scope-select" value={slug} onChange={e=>{pick(e.target.value);choose('')}}>{cats.map(c=><option key={c.slug} value={c.slug}>{c.name}</option>)}</select>
 <select aria-label={tr('Регион')} className="scope-select" value={region} onChange={e=>{select(e.target.value);write('');setDistrict('')}}><option value="">{tr('Весь Узбекистан')}</option>{regions.map(r=><option key={r.name}>{r.name}</option>)}</select>
 <input className="scope-select" placeholder={tr('Район')} value={district} onChange={e=>setDistrict(e.target.value)} list="research-districts"/>
 <datalist id="research-districts">{data?.districts.filter(d=>!city||d.city===city).map(d=><option key={d.id} value={d.name}>{d.city}</option>)}</datalist>
 <input className="scope-select" list="towns" placeholder={tr('Поиск города')} value={city} onChange={e=>{write(e.target.value);setDistrict('')}}/><datalist id="towns">{(area?.cities||data?.cities||[]).map(c=><option key={c}>{c}</option>)}</datalist>
 </div>
 <div className="row">{[query+' курсы филиалы цены',[current?.translations?.uz?.name,city||region,district,'kurslari manzil narx'].join(' '),[current?.translations?.en?.name,city||region,district,'Uzbekistan courses contacts'].join(' ')].map((q,i)=><a key={i} className="action" rel="noreferrer" target="_blank" href={'https://www.google.com/search?q='+encodeURIComponent(q)}>{['RU','UZ','EN'][i]}</a>)}<Link to="?tab=imports">Import Center</Link></div>
 <details><summary>{tr('Источники для проверки')} · {hits.length}</summary>{hits.map(([,link,contacts])=><div className="row" key={link}><a href={link} target="_blank" rel="noreferrer">{new URL(link).hostname}</a>{contacts&&<a href={contacts} target="_blank" rel="noreferrer">{tr('Контакты')}</a>}<button className="action" onClick={()=>choose(link)}>{tr('Выбрать')}</button></div>)}</details>
 <LeadForm key={url} initial={{...blank,source_url:url}} slug={slug} admin/>
 <div className="row"><h2>{tr('Требует обновления')} · {pending.length}</h2>
 <select className="scope-select" aria-label={tr('Требует обновления')} value={timing} onChange={e=>when(e.target.value)}>
 <option value="due">{tr('Проверить сейчас')}</option><option value="later">{tr('Запланировано')}</option>
 <option value="pending">{tr('На проверке')}</option><option value="verified">{tr('Подтверждено')}</option>
 </select></div>
 {leads.isError&&<p role="alert">{tr('Нужна настройка базы данных.')}</p>}
 {pending.map(l=>{
 const clean=s=>normalize(s).replace(/[^\p{L}\d]/gu,'')
 const same=centers.data?.find(c=>clean(c.name)===clean(l.name)||(/^https?:\/\//.test(c.website)&&c.website.split('/')[2]?.replace(/^www\./,'')===l.source_url.split('/')[2]?.replace(/^www\./,'')))
 const sites=branches.data?.filter(b=>b.center_id===same?.id)||[]
 return <section className="panel stack" key={l.id}>
 <b>{l.name} · {l.locality}</b>
 <a href={l.source_url} target="_blank" rel="noreferrer">{l.source_url}</a>
 <p>{l.evidence} · {l.origin} · {l.confidence} · {l.checked_on||'—'} · {l.review_after}</p>
 {same&&<><Link to={'/centers/'+same.id}>{tr('Такая запись уже есть.')}</Link><p>{sites.map(b=>b.address).join(' · ')}</p>
 {!sites.some(b=>b.address&&clean(l.locality).includes(clean(b.address)))&&<strong>{tr('Проверить новый филиал')}</strong>}</>}
 <div className="row">{[tr('Сайт'),tr('Логотип'),tr('Стоимость'),tr('Контакты'),tr('Филиалы')].map(k=><a key={k} target="_blank" rel="noreferrer" href={'https://www.google.com/search?q='+encodeURIComponent([l.name,l.locality,k].join(' '))}>{k}</a>)}</div>
 <div className="row">{Object.entries({verified:tr('Подтверждено'),duplicate:tr('Дубликат'),rejected:tr('Отклонить'),pending:tr('Проверить через месяц')}).map(([k,v])=><button key={k} className="action" onClick={()=>update(l.id,k)}>{v}</button>)}<Link to="?tab=centers">{tr('Центры')}</Link></div>
 </section>})}</div>
}
