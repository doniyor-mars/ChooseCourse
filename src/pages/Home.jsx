import {m, AnimatePresence, useReducedMotion} from 'motion/react'
import {X} from 'lucide-react'
import Academy from '../components/Academy'
import Prism from '../components/Prism'
import {brandStyle,identity} from '../lib/brand'
import {BrandImage, BrandLink} from '../components/Brand'
import {
  LocateFixed, MapPinned, SlidersHorizontal, List, Columns2, Search,
  MapPin,
  Wallet,
  Languages,
  CodeXml,
  PenTool,
  CarFront,
  ChartNoAxesCombined,
  GraduationCap,
  Pi,
  Blocks,
  LayoutGrid,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { tr } from '../i18n.js'
import ActiveFilters from '../components/ActiveFilters'
import { useFilters } from '../lib/useFilters'
import Center from '../components/Center'
import { mapPlaces } from '../lib/places'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getCatalog, logSearch } from '../api/courses'
import { catalogClient } from '../lib/supabase'
import { read } from '../lib/storage'
import { useAccount, result } from '../lib/account'
import History from '../components/History'
import { filtersFrom, historyEntry, remember, sensitive } from '../lib/history'
import { ages, defaults, findCourses, formats, prepareCatalog } from '../lib/catalog'
import {Categories,Groups} from '../components/Directory'
import {regions,regionOf} from '../lib/catalog'
import CourseCard from '../components/CourseCard'
import { locate } from '../lib/geo'
import City from '../components/City'
import { useLibrary } from '../lib/library'

const BranchMap = lazy(() => import('../components/BranchMap'))

function Filters({ data, filters, change, reset, invalid, origin }) {
  return (
    <aside className="min-w-0 p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">{tr('Фильтры')}</h2>
        <button className="text-sm font-semibold text-[var(--info)] hover:underline" onClick={reset}>
          {tr('Сбросить всё')}
        </button>
      </div>
      <div className="grid min-w-0 grid-cols-2 gap-4">
        <fieldset className="filter-block"><legend>{tr('Город или район')}</legend>
        <label>
          {tr('Район')}
          <select {...change('district')}>
            <option value="">{tr('Все районы')}</option>
            {data?.districts
              .filter((d) => (!filters.region||regionOf(d.city)===filters.region)&&(!filters.city || d.city === filters.city))
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {filters.city ? d.name : d.name + ' · ' + d.city}
                </option>
              ))}
          </select>
        </label>
        <label className="col-span-full">
          {tr('Радиус по прямой')}
          <select {...change('radius')} disabled={!origin}>
            <option value="">{tr('Без ограничений')}</option>
            {[1, 3, 5, 10, 20].map((n) => (
              <option key={n} value={n}>
                {tr('До')} {n} {tr('км')}
              </option>
            ))}
          </select>
        </label>
        </fieldset>
        <fieldset className="filter-block"><legend>{tr('Курсы')}</legend>
        <label className="col-span-full">
          {tr('Категория')}
          <select {...change('category')}>
            <option value="">{tr('Все категории')}</option>
            {data &&
              [...data.tree].map(([id, path]) => (
                <option key={id} value={id}>
                  {'— '.repeat(path.length - 1)}
                  {path.at(-1).name}
                </option>
              ))}
          </select>
        </label>
        <label>
          {tr('Формат')}
          <select {...change('format')}>
            <option value="">{tr('Любой')}</option>
            {Object.entries(formats).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="col-span-full">
          {tr('Возраст')}
          <select {...change('age')}>
            <option value="">{tr('Любой возраст')}</option>
            {Object.entries(ages).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        </fieldset>
        <fieldset className="col-span-full min-w-0">
          <legend>{tr('Цена, сум')}</legend>
          <div className="grid grid-cols-2 gap-2">
            <input
              {...change('min')}
              type="text"
              inputMode="numeric"
              placeholder={tr('От')}
              aria-label={tr('Цена от')}
              aria-invalid={invalid}
            />
            <input
              {...change('max')}
              type="text"
              inputMode="numeric"
              placeholder={tr('До')}
              aria-label={tr('Цена до')}
              aria-invalid={invalid}
            />
          </div>
        </fieldset>
        <fieldset className="filter-block"><legend>{tr('Параметры')}</legend>
        <label className="col-span-full">
          {tr('Продолжительность')}
          <select {...change('duration')}>
            <option value="">{tr('Без ограничений')}</option>
            {[...new Set(data?.items.map(c=>c.duration_text?.trim()).filter(t=>t && t.length<=120))]
              .sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).map(t=><option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="col-span-full">
          {tr('Пробный урок')}
          <select {...change('trial')}>
            <option value="">{tr('Без ограничений')}</option>
            <option value="yes">{tr('Да')}</option>
          </select>
        </label>
        <label className="col-span-full">
          {tr('Рейтинг')}
          <select {...change('rating')}>
            <option value="">{tr('Любой рейтинг')}</option>
            {[3, 4, 4.5, 4.8, 5].map((n) => (
              <option key={n} value={n}>
                {tr('От')} {n.toLocaleString('ru-RU')} ★
              </option>
            ))}
          </select>
        </label>
        </fieldset>
      </div>
      {filters.category && <p className="mt-3 text-sm text-[var(--info)]">{tr('Включая подкатегории')}</p>}
    </aside>
  )
}

function Results({ group, query, results, warning, reset, show, details, selected }) {
  const [limit, setLimit] = useState(12)
  if (query.isPending)
    return (
      <div className="grid gap-4">
        <p className="message catalog-loading" role="status">
          <span className="loading-line" aria-hidden="true"/>
          {tr('Загружаем курсы…')}
        </p>
        <div aria-hidden="true" className="grid grid-cols-1 gap-4 lg:grid-cols-2">{[1,2,3,4].map(i=><div key={i} className="skeleton"/>)}</div>
      </div>
    )
  if (query.isError)
    return (
      <div className="message" role="alert">
        {query.error.message}
        <button className="underline" onClick={() => query.refetch()}>
          {tr('Попробовать снова')}
        </button>
      </div>
    )
  if (warning) return null
  if (!query.data.items.length)
    return (
      <div className="message">
        <img src="/book.svg" alt="" width="52" height="52" />
        <h3 className="text-xl font-semibold">{tr('Пока нет доступных курсов')}</h3>
        <p className="text-[var(--muted)]">{tr('Курсы появятся здесь после добавления в каталог.')}</p>
      </div>
    )
  if (!results.length)
    return (
      <div className="message">
        <h3 className="text-xl font-semibold">{tr('Ничего не найдено')}</h3>
        <p>{tr('Попробуйте другое название или измените фильтры.')}</p>
        <div className="row">
          {[...new Set(query.data.items.filter((c) => c.path.length).map((c) => c.path.at(-1)))]
            .slice(0, 4)
            .map((c) => (
              <Link key={c.id} className="action" to={'/?city=&category=' + c.id}>
                {c.name}
              </Link>
            ))}
        </div>
        <button className="underline" onClick={reset}>
          {tr('Сбросить поиск и фильтры')}
        </button>
      </div>
    )
  return (
    <>
      {group!=='course'?<Groups mode={group} rows={results}/>:<>
      <m.ul initial={{opacity:.1}} animate={{opacity:1}} transition={{duration:.18}} className="result-grid grid gap-4">
        {results.slice(0, limit).map((course) => (
          <m.li layout="position" key={course.id}>
            <CourseCard
              course={course}
              show={show}
              details={details}
              active={selected?.courses.includes(course)}
            />
          </m.li>
        ))}
      </m.ul>
      {results.length > limit && (
        <button className="action mt-4 w-full" onClick={() => setLimit(limit + 12)}>
          {tr('Показать ещё')}
        </button>
      )}</>}
    </>
  )
}

export default function Home({ preset }) {
  const { profile, user } = useAccount()
  const popular = useQuery({
    queryKey: ['popular'],
    enabled: !!catalogClient && (location.pathname!=='/' || !!preset),
    queryFn: ({ signal }) =>
      result(catalogClient.rpc('popular_topics', {}, { get: true }).abortSignal(signal)),
    retry: false,
    staleTime: 300000,
  })
  const [offline, setOffline] = useState(!navigator.onLine)
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine)
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
    }
  }, [])
  const [origin, setOrigin] = useState(null)
  const locationRequest = useRef(0)
  const [locationStatus, setLocationStatus] = useState('')
  async function requestLocation() {
    const attempt = ++locationRequest.current
    setLocationStatus(tr('Определяем…'))
    try {
      const point = await locate()
      if (attempt !== locationRequest.current) return
      setOrigin(point)
      setLocationStatus(tr('Местоположение определено'))
    } catch (error) {
      if (attempt === locationRequest.current) setLocationStatus(error.message)
    }
  }
  const query = useQuery({ queryKey: ['catalog'], queryFn: getCatalog, select: prepareCatalog })
  const { history: records, change: store, favorites } = useLibrary()
  const [notice, setNotice] = useState('')
  const update = (rows) => store('history', rows)
  const { filters, setFilters, change, text, invalidPrice } = useFilters(query.data, preset)
  const [expanded, expand] = useState(false)
  const reduced=useReducedMotion()
  const trigger=useRef(null)
  const count=Object.keys(defaults).filter(k=>!['sort','search'].includes(k)&&filters[k]).length
  const [group,setGroup]=useState('course')
  const scope=regions.filter(r=>!filters.region||r.name===filters.region)
  const cities=[...new Set([...(query.data?.cities||[]).filter(c=>!filters.region||regionOf(c)===filters.region),...scope.flatMap(r=>r.cities)])]
  const choose = (city) => setFilters({ ...filters, search: sensitive(text) ? '' : text, city, district: '' })
  const { min, max } = filters
  const warning = invalidPrice
    ? tr('Введите цену в целых сумах от нуля.')
    : !origin && (filters.radius || filters.sort === 'near')
      ? tr('Для поиска по расстоянию определите местоположение или укажите точку на карте.')
      : [min, max].some((n) => Number(n) < 0 || !Number.isSafeInteger(Number(n)))
        ? tr('Введите цену в целых сумах от нуля.')
        : max !== '' && Number(min) > Number(max)
          ? tr('Цена «от» должна быть не больше цены «до».')
          : ''
  const reset = () => {
    setNotice('')
    setFilters({ ...defaults, city: '' })
  }
  const [params, navigate] = useSearchParams()
  const place = params.get('place')
  useEffect(() => {
    if (place && query.data) document.querySelector('.map-anchor')?.scrollIntoView({ block: 'nearest' })
  }, [place, query.data])
  const [view, setView] = useState(place ? 'map' : 'list')
  const [compact, toggle] = useState(false)
  const suggestions = [
    ...new Set([
      ...records.map((r) => r.query),
      ...(query.data?.items.flatMap((c) => [c.title, c.center, ...c.path.map((x) => x.name)]) || []),
    ]),
  ].filter(Boolean)
  const categories = useRef(null)
  const categoryButton=useRef(null)
  const topics = {
    languages: Languages,
    it: CodeXml,
    ielts: GraduationCap,
    math: Pi,
    design: PenTool,
    marketing: ChartNoAxesCombined,
    kids: Blocks,
    auto: CarFront,
  }
  const [id, select] = useState(place)
  const [picking, setPicking] = useState(false)
  const [opened, details] = useState(null)
  const results = useMemo(
    () => (query.data && !warning ? findCourses(query.data.items, filters, origin) : []),
    [query.data, filters, origin, warning],
  )
  const saved = results.filter((c) => favorites.includes('course:' + c.id))
  const recentIds = read('cc-recent-' + (user?.id || 'guest'), [])
  const recent =
    profile?.private_history || !Array.isArray(recentIds)
      ? []
      : recentIds.map((id) => results.find((c) => c.id === id)).filter(Boolean)
  const recommended = results.filter(
    (c) => !saved.includes(c) && saved.some((x) => x.category_id != null && x.category_id === c.category_id),
  )
  const nearby = origin
    ? results
        .filter((c) => c.branches.some((b) => b.distance != null))
        .map((c) => ({ ...c, nearest: Math.min(...c.branches.map((b) => b.distance ?? Infinity)) }))
        .sort((a, b) => a.nearest - b.nearest)
    : []
  const newest=results.filter(c=>c.summary?.added_on).sort((a,b)=>b.summary.added_on.localeCompare(a.summary.added_on))
  const homeHero=location.pathname==='/' && !preset && view==='list'
  const landing=homeHero && !['search','category','min','max','rating','trial','duration','age','format','district','radius'].some(key=>filters[key])
  const popularSchools=Array.from(new Map(results.filter(c=>c.summary?.popular_rank).map(c=>[c.center_id,c])).values()).sort((a,b)=>a.summary.popular_rank-b.summary.popular_rank)
  const schools = [...new Map(results.filter((c) => c.center).map((c) => [c.center_id, c.center])).entries()]
  const places = useMemo(() => (view === 'list' ? new Map() : mapPlaces(results)), [results, view])
  const selected = places.get(id)
  function show(branch) {
    details(null)
    select(branch)
    setView(view === 'both' ? 'both' : 'map')
    setPicking(false)
    requestAnimationFrame(() => document.querySelector('.map-anchor')?.scrollIntoView({ block: 'nearest' }))
  }
  const pick = useCallback(
    (point) => {
      locationRequest.current++
      setOrigin(point)
      setLocationStatus(tr('Точка выбрана вручную'))
      setPicking(false)
    },
    [setPicking],
  )
  function restore(stored) {
    const next = filtersFrom(stored)
    setFilters(next)
  }
  async function submit(e) {
    e.preventDefault()
    if (!query.isSuccess || warning) return
    const actual = {
      ...filters,
      sort: text && !new URLSearchParams(window.location.search).has('sort') ? 'relevance' : filters.sort,
      search: text.trim().replace(/\s+/g, ' '),
    }
    setNotice('')
    const entry = historyEntry(actual, findCourses(query.data.items, actual, origin).length)
    if (sensitive(entry.query)) return setNotice(tr('Запрос похож на личные данные и не сохранён.'))
    if (actual.search !== filters.search) setFilters(actual)
    update(remember(records, entry))
    document.querySelector('.catalog')?.scrollIntoView({ block: 'start' })
    if (
      !profile?.private_history &&
      entry.query &&
      !records.some((r) => r.id === entry.id && r.results_count === entry.results_count)
    ) {
      if (
        !(await logSearch(entry.query, entry.results_count).catch((error) => {
          console.warn('Search log', error.name)
          return false
        }))
      )
        setNotice(tr('Результаты доступны. Запрос не удалось записать на сервер.'))
    }
  }

  return (
    <main className={'pb-12 discover'+(homeHero?' landing':'')}>
      {offline && (
        <p role="alert" className="mb-4 rounded-xl bg-[var(--accent-soft)] p-3 text-[var(--ink)]">
          {tr('Нет интернета. Доступны только загруженные данные.')}
        </p>
      )}
      <section className={'intro'+(preset||location.pathname==='/courses'?' subcatalog':'')} data-reveal>
        {homeHero?<Academy/>:<Prism/>}
        {!preset?<><h1 className="ts-title">{tr('Какой курс вам подойдёт?')}</h1>
        <p>{tr('Ищите курсы по всему Узбекистану. Сравнивайте цены, программы и филиалы.')}</p></>:<h1 className="ts-title">{query.data?.tree.get(Number(filters.category))?.at(-1)?.name || filters.city || tr('Каталог')}</h1>}
        <form className="finder glass" onSubmit={submit}>
          <div>
            <Search />
            <input
              type="search"
              maxLength={120}
              list="suggestions"
              aria-label={tr('Поиск по каталогу')}
              placeholder={tr('Что хотите изучать?')}
              {...change('search')}
            />
            <datalist id="suggestions">
              {suggestions
                .filter((s) => s.toLowerCase().includes(text.toLowerCase().trim()))
                .slice(0, 12)
                .map((s) => (
                  <option key={s} value={s} />
                ))}
            </datalist>
          </div>
          <div>
            <MapPin />
            <select
              aria-label={tr('Город или район')}
              value={filters.district ? 'd' + filters.district : filters.city}
              onChange={(e) => {
                const area = query.data?.districts.find((d) => 'd' + d.id === e.target.value)
                setFilters({
                  ...filters,
                  city: area?.city ?? e.target.value,
                  district: area ? String(area.id) : '',
                  search: sensitive(text) ? '' : text,
                })
              }}
            >
              <option value="">{tr('Все города')}</option>
              {cities.map((c) => (
                <option key={c}>{c}</option>
              ))}
              {query.data?.districts.filter(d=>(!filters.region||regionOf(d.city)===filters.region)&&(!filters.city||filters.city===d.city)).map((d) => (
                <option key={d.id} value={'d' + d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Wallet />
            <input
              inputMode="numeric"
              aria-label={tr('Бюджет')}
              placeholder={tr('Бюджет')}
              {...change('max')}
            />
          </div>
          <button className="ts-button primary" disabled={!query.isSuccess || !!warning}>
            <span>{tr('Найти')}</span> {tr('курсы')}
          </button>
        </form>
        {warning && !expanded && <p role="alert">{warning}</p>}
        {!homeHero && popular.isError && (
          <small role="status">
            {tr('Популярные запросы')} · {tr('Ошибка загрузки')}
          </small>
        )}
        {!homeHero && popular.data?.length > 0 && (
          <div className="row justify-center mt-3">
            {tr('Популярные запросы')}
            {popular.data.map(({ topic }) => (
              <button
                key={topic}
                className="school"
                onClick={() =>
                  setFilters({ ...defaults, city: filters.city, sort: 'relevance', search: topic })
                }
              >
                {topic}
              </button>
            ))}
          </div>
        )}
        {homeHero&&<div className="next-step"><Link to="/ai">{tr('Подобрать с AI')}</Link>
          <Link to="/compare">{tr('Сравнить центры')} ↗</Link></div>}
      </section>
      {query.data?.tree.size > 0 && (
        <div className="topics" data-reveal>
          {Object.entries(topics).map(([slug, Icon]) => {
            const node = [...query.data.tree.values()].map((p) => p.at(-1)).find((n) => n.slug === slug)
            return (
              node && (
                <button
                  key={slug}
                  aria-pressed={filters.category === String(node.id)}
                  onClick={() =>
                    setFilters({
                      ...filters,
                      category: filters.category === String(node.id) ? '' : String(node.id),
                      search: '',
                    })
                  }
                >
                  <Icon />
                  {node.name}
                </button>
              )
            )
          })}
          <button ref={categoryButton} type="button" aria-haspopup="dialog" onClick={() => categories.current.showModal()}>
            <LayoutGrid />
            {tr('Все категории')}
          </button>
        </div>
      )}
      <dialog ref={categories} onClose={()=>categoryButton.current?.focus({preventScroll:true})} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();categories.current.close()}}} className="category-menu" aria-label={tr('Все категории')}>
        <div className="row mb-3 justify-between">
          <h2 className="text-lg font-bold">{tr('Все категории')}</h2>
          <button className="action" onClick={() => categories.current.close()}>
            {tr('Закрыть')}
          </button>
        </div>
        <Categories tree={query.data?.tree} selected={filters.category} choose={id=>{categories.current.close();setFilters({...filters,search:'',category:String(id)})}}/>
      </dialog>
      <div className="local-tools row">
        <m.button ref={trigger} className="open-filters primary" whileTap={{scale:.96}} aria-label={tr('Показать фильтры')} aria-haspopup="dialog" aria-expanded={expanded} onClick={() => expand(true)}>
          <SlidersHorizontal size={18}/><span>{tr('Фильтры')}</span><b>{count}</b>
        </m.button>
        <select className="scope-select" aria-label={tr('Регион')} value={filters.region} onChange={e=>setFilters({...filters,region:e.target.value,city:'',district:''})}><option value="">{tr('Весь Узбекистан')}</option>{regions.map(r=><option key={r.name}>{r.name}</option>)}</select>
        {filters.region&&!scope[0]?.cities.includes('Ташкент')&&(!filters.city||scope[0].districts.includes(filters.city))&&<select className="scope-select" aria-label={tr('Район области')} value={scope[0].districts.includes(filters.city)?filters.city:''} onChange={e=>choose(e.target.value)}><option value="">{tr('Все районы')}</option>{scope[0].districts.map(d=><option key={d}>{d}</option>)}</select>}
        <City cities={cities} city={filters.city} choose={choose} origin={origin} />
        <button
          className="action geo"
          disabled={locationStatus === tr('Определяем…')}
          onClick={requestLocation}
        >
          <LocateFixed size={17}/>{tr('Моё местоположение')}
        </button>
        <button
          className="action pick"
          onClick={() => {
            show(null)
            setPicking(true)
          }}
        >
          <MapPinned size={17}/>{tr('Выбрать на карте')}
        </button>
        <span role="status">{locationStatus}</span>
        <History records={records} update={update} restore={restore} />
      </div>
      {landing && results.length>0 &&
        <section className="spotlight">
          <div className="row justify-between"><h2>{popularSchools.length?tr('Популярные учебные центры'):tr('Центры')}</h2>
            <Link to="/centers">{tr('Все центры')} →</Link></div>
          <div className="featured-grid">
            {(popularSchools.length?popularSchools:[...new Map(results.map(c=>[c.center_id,c])).values()].sort((a,b)=>Number(!!identity(b.centers).logo)-Number(!!identity(a.centers).logo))).slice(0,3).map(c=>
              <BrandLink key={c.center_id} className="featured-school" style={brandStyle(c.centers)} to={'/centers/'+c.center_id}>
                <div className="brand-strip"><BrandImage center={c.centers}/><strong>{c.center}</strong></div>
                <p>{c.centers?.description || c.title}</p>
                <footer>{c.summary?.center_rating!=null?'★ '+c.summary.center_rating:formats[c.format]}<span>{tr('Подробнее')} ↗</span></footer>
              </BrandLink>)}
          </div>
        </section>}
      {notice && <p role="status">{notice}</p>}
      {query.data?.summaryError&&<p role="status">{tr('Сведения об оценках недоступны.')} <button className="school" onClick={()=>query.refetch()}>{tr('Попробовать снова')}</button></p>}
      <div className="catalog mt-6">
        <AnimatePresence onExitComplete={()=>trigger.current?.focus({preventScroll:true})}>
          {expanded && (
            <m.dialog key="filters" className="filter-sheet glass" aria-label={tr('Фильтры')}
              ref={node=>{if(node && !node.open) node.showModal()}}
              initial="hidden" animate="open" exit="hidden"
              variants={{hidden:{opacity:0,y:reduced?0:44},open:{opacity:1,y:0}}}
              transition={{duration:reduced?0:.21,ease:[.2,.75,.25,1]}}
              onClick={e=>{if(e.target===e.currentTarget) expand(false)}}
              onCancel={e=>{e.preventDefault();expand(false)}}>
              <m.div className="sheet-grip" aria-hidden="true" onPanEnd={(_,info)=>{
                if(info.offset.y>54 || (info.offset.y>12 && info.velocity.y>450))expand(false)
              }}/>
              <div className="sheet-scroll">
              <button type="button" className="sheet-x" aria-label={tr('Закрыть')} onClick={()=>expand(false)}><X/></button>
              <Filters data={query.data} filters={filters} change={change} reset={reset} invalid={!!warning} origin={origin}/>
              <div className="row my-2">
                <button className="action" onClick={requestLocation}>
                  {tr('Моё местоположение')}
                </button>
                <button
                  className="action"
                  onClick={() => {
                    expand(false)
                    show(null)
                    setPicking(true)
                  }}
                >
                  {tr('Выбрать на карте')}
                </button>
                {locationStatus}
              </div>
              {warning && <p role="alert">{warning}</p>}
              </div>
              <footer><button className="primary" onClick={()=>expand(false)}>
                {tr('Показать результаты')} · {results.length}
              </button></footer>
            </m.dialog>
          )}
        </AnimatePresence>
        <section className="min-w-0" aria-label={tr('Результаты поиска')}>
          <div className="sortbar mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl font-bold tracking-tight">{tr('Каталог курсов')}{query.isSuccess && !warning && <span aria-live="polite" className="total" aria-label={tr('Найдено курсов —')+' '+results.length}>{results.length}</span>}</h2>
            <select className="sm:max-w-56" aria-label={tr('Сортировка')} {...change('sort')}>
              <option value="relevance">{tr('По соответствию')}</option>
              <option value="rating">{tr('По рейтингу')}</option>
              <option value="near" disabled={!origin}>
                {tr('Сначала ближайшие')}
              </option>
              <option value="cheap">{tr('Сначала дешевле')}</option>
              <option value="expensive">{tr('Сначала дороже')}</option>
            </select>
            <div className="row switch-view">
              <button
                className="action"
                aria-pressed={!compact && view === 'list'}
                onClick={() => {
                  toggle(false)
                  setView('list')
                }}
              >
                <LayoutGrid size={17}/>{tr('Сетка')}
              </button>
              {Object.entries({ list: tr('Список'), map: tr('Карта'), both: tr('Список + карта') }).map(
                ([key, label]) => (
                  <button
                    key={key}
                    aria-pressed={view === key && (key !== 'list' || compact)}
                    className={'action ' + (key === 'both' ? 'wide-only' : '')}
                    onClick={() => {
                      toggle(key === 'list')
                      setView(key)
                      setPicking(false)
                    }}
                  >
                    {key==='list'?<List size={17}/>:key==='map'?<MapPinned size={17}/>:<Columns2 size={17}/>}{label}
                  </button>
                ),
              )}
            </div>
          </div>
          <div className="group-by row">{Object.entries({course:tr('Курсы'),center:tr('Центры'),branch:tr('Филиалы')}).map(([k,label])=><button key={k} aria-pressed={group===k} onClick={()=>setGroup(k)}>{group===k&&<m.i layoutId="group-lens" transition={{type:'spring',stiffness:460,damping:34}}/>}{label}</button>)}</div>
          <ActiveFilters
            data={query.data}
            filters={filters}
            remove={(key) => setFilters({ ...filters, [key]: '',...(key==='city'?{district:''}:key==='region'?{city:'',district:''}:{}) })}
          />
          
          <div className={view === 'both' ? 'combined' : ''}>
            {view !== 'list' && (
              <div className="map-anchor">
                <Suspense fallback={<p>{tr('Загружаем карту…')}</p>}>
                  <BranchMap
                    {...{
                      origin,
                      places,
                      selected,
                      select,
                      picking,
                      pick,
                      details,
                      locationStatus,
                      requestLocation,
                    }}
                    close={() => {
                      if (place) {
                        const next = new URLSearchParams(params)
                        next.delete('place')
                        navigate(next, { replace: true })
                      }
                      setView('list')
                      setPicking(false)
                    }}
                    startPick={() => setPicking(!picking)}
                  />
                </Suspense>
              </div>
            )}
            {opened && (
              <Center course={opened} items={query.data.items} close={() => details(null)} show={show} />
            )}
            <div
              className={compact ? 'compact' : ''}
              hidden={view === 'map' && !!results.length}
              aria-live="polite"
            >
              
              <Results group={group}
                key={JSON.stringify(filters)}
                query={query}
                results={results}
                warning={warning}
                reset={reset}
                {...{ show, details, selected }}
              />
            </div>
          </div>
        </section>
      </div>
      {view === 'list' &&
        [
          [tr('Недавно просмотренные'), recent],
          [tr('Недавно добавленные'),newest],
          [tr('Рядом с вами'), nearby],
          [tr('По вашим избранным'), recommended],
        ].map(
          ([label, rows]) =>
            rows.length > 0 && (
              <section key={label} className="schools" data-reveal>
                <h2>{label}</h2>
                <div className="tiles">
                  {rows.slice(0, 4).map((c) => (
                    <Link key={c.id} to={'/course/' + c.id}>
                      {c.title} · {c.center}
                    </Link>
                  ))}
                </div>
              </section>
            ),
        )}
      {!landing && view === 'list' && schools.length > 1 && (
        <section className="schools">
          <h2>{tr('Центры')}</h2>
          <div className="tiles">
            {schools.length>24&&<Link to="/centers">{tr('Показать ещё')} · {schools.length}</Link>}
              {schools.slice(0,24).map(([id, name]) => (
              <BrandLink key={id} to={'/centers/' + id}>
                {name}
              </BrandLink>
            ))}
          </div>
        </section>
      )}
      {landing &&
        <section className="guide">
          <h2>{tr('Как работает ChooseCourse')}</h2>
          <ol>{[tr('Найдите курс по направлению и цене'),tr('Изучите программы и филиалы'),tr('Сравните условия и сохраните избранное')].map(step=><li key={step}>{step}</li>)}</ol>
          <Link className="primary" to="/courses">{tr('Каталог курсов')} →</Link>
        </section>}
    </main>
  )
}
