import {flushSync} from 'react-dom'
import {brandStyle} from '../lib/brand'
import {BrandLink} from './Brand'
import {provenRating} from '../lib/directory'
import Artwork from './Artwork'
import {tr} from '../i18n.js'
import {ages, formats} from '../lib/catalog'
import {meters, validPoint} from '../lib/geo'
import {price,priceNote} from '../lib/places'
import {HeartButton,CompareButton} from './Save'
import {Apply} from './Applications'
import {Link} from 'react-router-dom'
import {MapPin,Star,Clock3,MapPinned} from 'lucide-react'

export default function CourseCard({course,show,details,active}) {
  const {title,path,center,best,branches,format,age_group,duration_text,summary}=course
  const rating=summary?.center_rating??provenRating(best)
  const count=summary?.center_rating!=null?summary.review_count:best?.rating_count
  const url='/course/'+course.id
  const meta=[formats[format],ages[age_group],duration_text].filter(Boolean)
  const pinned=branches.find(validPoint)
  return <article style={brandStyle(course.centers)} data-active={active} className="course flex h-full flex-col wrap-anywhere">
    <Link to={url} className="course-cover" aria-label={tr('Открыть курс')+' · '+title}>
      <Artwork course={course}/>
    </Link>
    <div className="row tools"><HeartButton id={course.id}/><CompareButton id={course.id}/></div>
    <div className="card-byline">
      <BrandLink className="school" to={'/centers/'+course.center_id}>{center}</BrandLink>
      <small title={summary?.center_rating!=null?tr('Отзывы ChooseCourse'):best?.rating_source}>
        <Star size={14} fill={rating!=null?'currentColor':'none'}/>
        {rating==null?tr('Нет оценок'):Number(rating).toLocaleString('ru-RU')+(count!=null?' ('+count+')':'')}
      </small>
    </div>
    <h3><Link to={url}>{title}</Link></h3>
    <small className="subject-path">{path.map(c=>c.name).join(' / ')}</small>
    {meta.length>0 && <p><Clock3 size={16}/>{meta.join(' · ')}</p>}
    {course.centers?.area&&<p><MapPin size={16}/>{course.centers.area.locality} · {tr('Приём после 9 класса')} 2026/27</p>}
    {best && <p className="address"><MapPin size={16}/>
      {[best.district||best.city,best.address,best.distance!=null&&meters(best.distance)+' '+tr('по прямой'),branches.length>1&&tr('Ещё филиалов —')+(branches.length-1)].filter(Boolean).join(' · ')}
    </p>}
    {best&&!course.branch_id&&!course.sites&&<small>{tr('Уточните наличие программы в филиале')}</small>}<div className="card-bottom">
      <strong className="card-price" title={priceNote(course)}>{price(course)}</strong>
      <div className="card-actions">
        <button className="action" onClick={event=>{
          const open = () => details(course)
          if (!document.startViewTransition || !event.detail || matchMedia('(prefers-reduced-motion: reduce)').matches) return open()
          const card=event.currentTarget.closest('article')
          card.style.viewTransitionName='course-preview'
          const transition = document.startViewTransition(()=>{
            // Only one element may own the shared name in each snapshot.
            card.style.removeProperty('view-transition-name')
            flushSync(open)
          })
          transition.ready.catch(()=>card.style.removeProperty('view-transition-name'))
        }}>{tr('Подробнее')}</button>
        {format!=='online'&&pinned&&<button className="action" title={tr('На карте')} aria-label={tr('На карте')} onClick={()=>show(pinned.id)}><MapPinned size={18}/></button>}
        <Apply course={course} compact/>
      </div>
    </div>
  </article>
}
