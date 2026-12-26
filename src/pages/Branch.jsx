import {brandStyle} from '../lib/brand'
import {Link,useParams} from 'react-router-dom'
import {tr} from '../i18n'
import {useCatalog} from '../lib/account'
import {Mark} from '../components/Directory'
import {CompareButton,HeartButton} from '../components/Save'
import {validPoint} from '../lib/geo'
import {price} from '../lib/places'
export default function Branch(){
 const {key}=useParams()
 const {data,isError,isLoading}=useCatalog()
 if(isLoading||isError)return <p>{isError?tr('Ошибка загрузки'):tr('Загрузка…')}</p>
 const c=data.items.find(x=>x.centers?.branches.some(b=>b.id===key))
 if(!c)return <p>{tr('Страница не найдена.')}</p>
 const b=c.centers.branches.find(x=>x.id===key)
 const courses=data.items.filter(x=>x.branch_id===key||x.sites?.some(s=>s.id===key))
 return <main className="stack panel" style={brandStyle(c.centers)}>
 <div className="row"><Mark center={c.centers}/><Link to={'/centers/'+c.center_id}>{c.center}</Link><CompareButton id={'branch:'+key}/><HeartButton type="branch" id={key}/></div>
 <h1>{[b.city,b.district,b.address].filter(Boolean).join(' · ')}</h1>
 <p>{[b.hours,b.phone,b.contacts].filter(Boolean).join(' · ')}</p>
 {b.rating_count>0&&b.rating_checked_at&&b.rating_source&&<p>{tr('Внешний рейтинг')} · {b.rating} ({b.rating_count}) · {b.rating_source} · {b.rating_checked_at}</p>}
 {b.source_url&&/^https:\/\//.test(b.source_url)&&<a href={b.source_url} rel="noreferrer">{tr('Источник')}</a>}
 {validPoint(b)&&<Link className="action" to={'/?city=&place='+b.id}>{tr('На карте')}</Link>}
 {!courses.length&&<p>{tr('Уточните наличие программы в филиале')}</p>}
 {courses.map(x=>{
 const fact=x.sites?.find(s=>s.id===key)
 return <div className="branch-offer" key={x.id}><Link key={x.id} to={'/course/'+x.id}>{x.title} · {price(x)} · {x.schedule}</Link>{fact&&<a target="_blank" rel="noreferrer" href={fact.source}>{tr('Источник')} · {fact.checked}</a>}</div>})}
 <Link className="action" to="/suggest">{tr('Предложить учебный центр')}</Link>
 </main>
}
