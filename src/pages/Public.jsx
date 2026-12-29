import { brandStyle, identity } from '../lib/brand'
import { BrandLink, BrandImage } from '../components/Brand'
import { useSearchParams } from 'react-router-dom'
import { price, priceNote } from '../lib/places'
import { Apply } from '../components/Applications'
import { CompareButton } from '../components/Save'
import { formats, ages } from '../lib/catalog'
import Artwork from '../components/Artwork'
import { validPoint } from '../lib/geo'
import { useEffect, useState, useRef, lazy, Suspense } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { catalogClient } from '../lib/supabase'
import { read, save } from '../lib/storage'
import { useAccount, useCatalog } from '../lib/account'
import { localized, tr } from '../i18n'
import { findCourses, defaults } from '../lib/catalog'
import { centerPath, slug } from '../lib/slug'
import { readAll, centerFields } from '../api/courses'
import Seo from '../components/Seo'
import CourseCard from '../components/CourseCard'
import Center from '../components/Center'
import Reviews from '../components/Reviews'
import { HeartButton } from '../components/Save'
import Home from './Home'

const Schools = lazy(() => import('./Schools'))
const CenterMap = lazy(() => import('../components/CenterMap'))
function Missing() {
  return (
    <main className="panel stack">
      <Seo hidden name="404" />
      <h1>404</h1>
      {tr('Страница не найдена.')}
      <Link to="/">{tr('На главную')}</Link>
    </main>
  )
}
export default function Public({ type }) {
  const { key, city, district } = useParams()
  const [params, setParams] = useSearchParams()
  const needle = params.get('q') || ''
  const limit = Math.min(1000, Math.max(24, Number(params.get('limit')) || 24))
  const filterDirectory = (q, count=24) => {
    const next = new URLSearchParams(params)
    if (q) next.set('q', q)
    else next.delete('q')
    if (count>24) next.set('limit', count)
    else next.delete('limit')
    setParams(next, {replace:true, preventScrollReset:true})
  }
  const [opened, details] = useState()
  const query = useCatalog()
  const viewed = useRef(null)
  const { user, profile, loading } = useAccount()
  const centers = useQuery({
    queryKey: ['public-centers'],
    enabled: type === 'centers',
    queryFn: ({ signal }) => readAll(catalogClient, 'centers', centerFields, signal),
  })
  useEffect(() => {
    if (loading || profile?.private_history || (user && !profile)) return
    if (type === 'course' && viewed.current !== key && query.data?.items.some((c) => c.id === key)) {
      viewed.current = key
      const shelf = 'cc-recent-' + (user?.id || 'guest')
      const old = read(shelf, [])
      save(shelf, [...new Set([key, ...(Array.isArray(old) ? old : [])])].slice(0, 8))
      catalogClient
        .from('course_views')
        .insert({ course_id: key })
        .then(({ error }) => {
          if (error) console.warn('View unavailable')
        })
    }
  }, [type, key, query.data, loading, user, profile])
  if(type==='centers' && !key && params.get('view')==='schools')
    return <Suspense fallback={<main aria-busy="true" className="stack"><progress/></main>}><Schools/></Suspense>
  if (query.isError || centers.isError)
    return (
      <main role="alert" className="message">
        {tr('Ошибка загрузки')}{' '}
        <button
          className="action"
          onClick={() => {
            if (query.isError) query.refetch()
            if (centers.isError) centers.refetch()
          }}
        >
          {tr('Попробовать снова')}
        </button>
      </main>
    )
  if (!query.data || centers.isLoading) {
    const pending = type === 'centers' && key && query.data?.items.find(c => c.center_id === key)?.centers
    return <main className="stack detail" style={brandStyle(pending)} aria-busy="true">
      {pending && <div className="brand-cover brand-banner"><BrandImage center={pending} full/></div>}
      <p role="status">{tr('Загрузка…')}</p>
      <div className="panel skeleton" aria-hidden="true"/>
    </main>
  }
  const data = query.data
  if (type === 'courses') {
    const path = [...data.tree.values()].find((p) => p.at(-1).slug === key)
    if (key && !path) return <Missing />
    const category = path?.at(-1)
    return (
      <>
        <Seo name={category?.name} />
        <div className="row catalog-path mb-4">
          {[...data.tree.values()]
            .filter(
              (p) => p.length === (path?.length || 0) + 1 && p.at(-1).parent_id == (category?.id ?? null),
            )
            .map((p) => (
              <Link className="action" key={p.at(-1).id} to={'/courses/' + p.at(-1).slug}>
                {p.at(-1).name}
              </Link>
            ))}
        </div>
        <Home key={key} preset={{ category: category ? String(category.id) : '' }} />
      </>
    )
  }
  if (city) {
    const name = data.cities.find((v) => slug(v) === city)
    const d = data.districts.find((v) => v.city === name && slug(v.name) === district)
    if (!name || (district && !d)) return <Missing />
    return (
      <>
        <Seo name={d?.name || name} />
        <Home key={city + district} preset={{ city: name, district: d ? String(d.id) : '' }} />
      </>
    )
  }
  const list = centers.data || []
  const byCenter=new Map()
  for(const c of data.items){
    if(!byCenter.has(c.center_id))byCenter.set(c.center_id,[])
    byCenter.get(c.center_id).push(c)
  }
  const filtered=list.filter(c=>[c.name,c.name==='Registon'?'Registan':'',localized(c).name,byCenter.get(c.id)?.[0]?.centers.area?.locality,...c.branches.flatMap(b=>[b.city,b.address])].join(' ').toLowerCase().includes(needle.trim().toLowerCase()))
  filtered.sort((a,b)=>Number(!!identity(b).logo)-Number(!!identity(a).logo) || a.name.localeCompare(b.name))
  if (type === 'centers' && !key)
    return (
      <main className="stack centers-page">
        <Seo name={tr('Центры')} />
        <div className="row"><h1>{tr('Центры')}</h1><Link className="action" to="?view=schools">{tr('Школы')} ↗</Link></div>
        <label>{tr('Название или адрес')}<input className="subject-find" type="search" value={needle} onChange={e=>{filterDirectory(e.target.value)}}/></label>
        <p role="status">{tr('Центры')} · {filtered.length}</p>
        {!filtered.length && tr('Нет данных')}
        <div className="tiles directory-grid">
          {filtered.slice(0,limit).map((c) => (
            <div className="panel stack school-card" style={brandStyle(c)} key={c.id}>
              <BrandLink className="brand-cover" aria-label={localized(c).name} to={centerPath(c,list)}>
                <BrandImage center={c} full/>
              </BrandLink>
              <small>
                {tr('Филиалы')} · {c.branches.length} · {tr('Курсы')} ·{' '}
                {byCenter.get(c.id)?.length||0}
              </small>
              <BrandLink className="center-name" to={centerPath(c, list)}>{localized(c).name}<span className="center-more">{tr('Подробнее')} <span aria-hidden="true">↗</span></span></BrandLink>
              <p className="text-sm font-normal">{localized(c).description}</p>
              <div className="row"><HeartButton type="center" id={c.id} /><CompareButton id={"center:"+c.id}/></div>
            </div>
          ))}
        </div>
        {filtered.length>limit&&<button className="action" onClick={()=>filterDirectory(needle,limit+24)}>{tr('Показать ещё')}</button>}
      </main>
    )
  const center =
    type === 'centers' && list.find((c) => c.id === key || centerPath(c, list) === '/centers/' + key)
  const courses = findCourses(
    data.items.filter((c) => (center ? c.center_id === center.id : c.id === key)),
    defaults,
  )
  if (!center && !courses.length) return <Missing />
  const item = center ? localized(center) : courses[0]
  const name = item.name || item.title
  const points = center ? center.branches.filter(validPoint) : []
  const show = (id) => location.assign('/?city=&place=' + id)
  return (
    <main className="stack detail" style={brandStyle(center || item.centers)}>
      <div className="row"><Link className="school" to="/courses">{tr('Каталог')}</Link> / <Link className="school" to={'/centers'+(center?'':'/'+item.center_id)}>{center?tr('Центры'):item.center}</Link></div>
      <Seo
        name={name}
        description={item.description}
        entity={
          center
            ? { '@type': 'EducationalOrganization', name, image: center.logo || undefined }
            : { '@type': 'Course', name, provider: { '@type': 'Organization', name: item.center } }
        }
      />
      {center ? <div className="brand-cover brand-banner"><div className="brand-title"><BrandImage center={center}/><h1>{name}</h1></div>
        <div><strong>{courses.length}</strong>{tr('Курсы')}</div><div><strong>{center.branches.length}</strong>{tr('Филиалы')}</div>
      </div> : <Artwork course={courses[0]}/>} 
      {center?.logo?.includes('/center-media/') && courses[0]?.centers?.official_source==='https://www.goethe.de/ins/uz/ru/spr/kur.html' && (
        <small>
          <a href="https://commons.wikimedia.org/wiki/File:Logo_Goethe-Institut.png" rel="noreferrer" target="_blank">© Goethe-Institut e.V.</a>
          {' · '}<a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noreferrer" target="_blank">CC BY-SA 4.0</a>
          {' · PNG → WebP 640 × 300'}
        </small>
      )}
      <div className="row">
        {!center && <h1>{name}</h1>}
        <small>{courses[0]?.summary?.center_rating!=null?'★ '+courses[0].summary.center_rating+' ('+courses[0].summary.review_count+')':data.summaryError?tr('Сведения об оценках недоступны.'):tr('Нет оценок')}</small>
        {center&&courses.length>0&&<a className="primary" href="#programs">{tr('Выбрать курс')}</a>}
        {center && <><HeartButton type="center" id={item.id} /><CompareButton id={"center:"+item.id}/></>}
      </div>
      {courses[0]?.centers?.area&&<p>{courses[0].centers.area.locality} · {tr('Приём после 9 класса')} 2026/27</p>}
      {center&&/^https:\/\//.test(courses[0]?.centers?.official_source)&&<a href={courses[0].centers.official_source} target="_blank" rel="noreferrer">{tr('Источник')}</a>}
      {item.program_source&&/^https:\/\//.test(item.program_source)&&<a href={item.program_source} target="_blank" rel="noreferrer">{tr('Источник')}</a>}
      {center && (courses[0]?.centers?.founded_year || courses[0]?.centers?.verified_on) && <small>{[courses[0]?.centers?.founded_year,courses[0]?.centers?.verified_on&&tr('Проверено ')+String(courses[0].centers.verified_on).slice(0,10)].filter(Boolean).join(' · ')}</small>}
      {item.description && item.description !== 'choosecourse-demo-abdf227e' && <p>{item.description}</p>}
      {center ? (
        <>
          <div className="row empty:hidden">
            {(center.gallery || []).filter(Boolean).map((url) => (
              <img
                key={url}
                className="size-32 rounded-xl object-cover"
                loading="lazy"
                alt={name}
                src={url}
                onError={e=>{e.currentTarget.hidden=true}}
              />
            ))}
          </div>
          <div className="row contacts empty:hidden">
            {center.phone && (
              <a className="primary" href={'tel:' + center.phone.replace(/[^+0-9]/g, '')}>
                {center.phone}
              </a>
            )}
            {center.email && <a href={'mailto:' + center.email}>{center.email}</a>}
            {[center.website, center.instagram, center.telegram].filter(Boolean).map((url) =>
              /^https?:\/\//i.test(url) ? (
                <a key={url} className="action" href={url} rel="noreferrer" target="_blank">
                  {url.split('/')[2]}
                </a>
              ) : (
                <span key={url}>{url}</span>
              ),
            )}
          </div>
          {center.branches.length>0 && <h2>{tr('Филиалы центра')}</h2>}
          {points.length > 0 && (
            <Suspense fallback={<p>{tr('Загружаем карту…')}</p>}>
              <CenterMap key={center.id} branches={points} show={show} />
            </Suspense>
          )}
          {center.branches.map((b) => (
            <div key={b.id} className="row branch-line">
              <Link to={"/branch/"+b.id}>{tr("Филиал")}</Link><CompareButton id={"branch:"+b.id}/><HeartButton id={b.id} type="branch" />
              {validPoint(b) && (
                <button className="action" onClick={() => show(b.id)}>
                  {tr('Мой маршрут')}
                </button>
              )}
              {[
                b.city,
                data.districts.find((d) => d.id === b.district_id)?.name,
                b.address,
                b.hours,
                b.phone,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          ))}
        </>
      ) : (
        <>
          <div className="detail-grid">
            <section className="stack">
              <div className="row">
                <HeartButton id={item.id} />
                <CompareButton id={item.id} />
                <Link className="school" to={'/centers/' + item.center_id}>
                  {item.center}
                </Link>
              </div>
              <p>{item.centers?.description}</p>
              <p>
                {[
                  item.path.map((p) => p.name).join(' / '),
                  formats[item.format],
                  ages[item.age_group],
                  item.duration_text,
                  item.program,
                  item.schedule,
                  item.teaching_language,
                  item.teachers,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {item.branches.length > 0 && <h2>{tr('Филиалы центра')}</h2>}
              {item.branches.length > 1 && !item.branch_id && !item.sites && (
                <p>{tr('Курс указан для центра. Уточните наличие группы в выбранном филиале.')}</p>
              )}
              {item.branches.map((b) => (
                <div className="row" key={b.id}>
                  <p>{[b.city, b.district, b.address].filter(Boolean).join(', ')}</p>
                  {validPoint(b) && (
                    <button className="action" onClick={() => show(b.id)}>
                      {tr('Мой маршрут')}
                    </button>
                  )}
                </div>
              ))}
            </section>
            <aside className="panel stack">
              <h2>{price(item)}</h2>
              <small>{priceNote(item)}</small>
              {item.centers?.website?.startsWith('https://')&&<a className="school" rel="noreferrer" target="_blank" href={item.centers.website}>{tr('Сайт')}</a>}
              {item.price_source?.startsWith('https://') && (
                <a className="school" target="_blank" rel="noreferrer" href={item.price_source}>
                  {tr('Источник цены')}
                </a>
              )}
              <Apply course={item} />
              {item.centers?.phone && (
                <a href={'tel:' + item.centers.phone.replace(/[^+0-9]/g, '')}>{item.centers.phone}</a>
              )}
            </aside>
          </div>
        </>
      )}
      {center && courses.length > 0 && (
        <h2 id="programs">
          {tr('Курсы центра')} · {courses.length}
        </h2>
      )}
      {center && courses.length>0 && (
        <div className="tiles center-programs">
          {courses.map((c) => (
            <CourseCard key={c.id} course={c} show={show} details={details} />
          ))}
        </div>
      )}
      <Reviews center={center ? center.id : item.center_id} />
      {opened && <Center course={opened} items={data.items} close={() => details(null)} show={show} />}
    </main>
  )
}
