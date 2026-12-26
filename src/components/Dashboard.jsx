import { tr } from '../i18n.js'
import { useLayoutEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { useRows, useAccount, message } from '../lib/account'
import { dates, groups, means, freshness } from '../lib/analytics'
import { validPoint } from '../lib/geo'
function Metric({value}) {
  const number=useRef(null)
  const previous=useRef(value)
  useLayoutEffect(()=>{
    const el=number.current
    const start=previous.current
    previous.current=value
    el.textContent=String(value)
    if(!Number.isInteger(value)||!Number.isInteger(start)||start===value)return
    const media=gsap.matchMedia()
    media.add('(prefers-reduced-motion: no-preference)',()=>{
      const state={amount:start}
      gsap.to(state,{amount:value,duration:0.25,ease:'power2.out',
        onUpdate:()=>{el.textContent=String(Math.round(state.amount))}})
      return ()=>{el.textContent=String(value)}
    })
    return ()=>media.revert()
  },[value])
  return <h2 aria-label={String(value)}><span aria-hidden="true" ref={number}>{value}</span></h2>
}
function Chart({ title, items }) {
  const max = Math.max(...items.map((r) => r[1]), 1)
  return (
    <section className="panel stack metric-chart">
      <h2>{title}</h2>
      {!items.length
        ? tr('Нет данных')
        : items.map(([k, v]) => (
            <div key={k}>
              {k} · <b>{v.toLocaleString()}</b>
              <div className="bar" style={{ width: (100 * v) / max + '%' }} />
            </div>
          ))}
    </section>
  )
}
const day = (n) => new Date(Date.now() - n * 86400000).toLocaleDateString('sv-SE')
export default function Dashboard({ center }) {
  const { role } = useAccount()
  const admin = role === 'admin'
  const [start, from] = useState(day(29)),
    [end, to] = useState(day(0))
  const users = useRows('profiles', {}, admin),
    search = useRows('search_log', {}, admin),
    views = useRows('course_views')
  const centers = useRows('centers'),
    branches = useRows('branches'),
    courses = useRows('courses'),
    categories = useRows('categories')
  const apps = useRows('applications'),
    reviews = useRows('feedback'),
    claims = useRows('claims', {}, admin),
    settings = useRows('settings')
  const all = [
    centers,
    branches,
    courses,
    categories,
    apps,
    views,
    settings,
    reviews,
    ...(admin ? [users, search, claims] : []),
  ]
  if (all.some((q) => q.isPending)) return <p>{tr('Загрузка…')}</p>
  const failure = all.find((q) => q.error)
  if (failure) return <p role="alert">{message(failure.error)}</p>
  const period = (q) => dates(q.data || [], start, end)
  const local = (r) => !center || r.center_id === center
  const list = courses.data.filter(local),
    bs = branches.data.filter(local)
  const names = new Map(list.map((c) => [c.id, c.title]))
  const cat = (id) => categories.data.find((r) => r.id === id)?.name || '—'
  const seen = period(views).filter((v) => names.has(v.course_id)),
    applications = period(apps).filter(local)
  const metrics = {
    [tr('Курсы')]: list.length,
    [tr('Филиалы')]: bs.length,
    [tr('Заявки')]: applications.length,
    [tr('Просмотры')]: seen.length,
    [tr('Зачислены, %')]: applications.length
      ? Math.round((100 * applications.filter((x) => x.status === 'enrolled').length) / applications.length)
      : '—',
    [tr('Устаревшие цены')]: list.filter((c) => freshness(c, settings.data[0]) === tr('Устарело')).length,
    ...(admin && {
      [tr('Пользователи')]: users.data.length,
      [tr('Центры')]: centers.data.length,
      [tr('Регистрации')]: period(users).length,
      [tr('Центры без координат')]: centers.data.filter(
        (c) => !bs.some((b) => b.center_id === c.id && validPoint(b)),
      ).length,
      [tr('На модерации')]: [...reviews.data, ...claims.data].filter((r) => r.status === 'pending').length,
    }),
  }
  return (
    <div className="stack">
      <div className="row dashboard-period">
        {[1, 7, 30, 90].map((n) => (
          <button
            key={n}
            className="action"
            onClick={() => {
              from(day(n - 1))
              to(day(0))
            }}
          >
            {n === 1 ? tr('Сегодня') : n === 90 ? tr('3 месяца') : n + tr(' дн.')}
          </button>
        ))}
        <input
          type="date"
          aria-label={tr('С даты')}
          value={start}
          max={end}
          onChange={(e) => from(e.target.value)}
        />
        <input
          type="date"
          aria-label={tr('До даты')}
          min={start}
          value={end}
          onChange={(e) => to(e.target.value)}
        />
      </div>
      <p>{tr('Период применяется к событиям. Остальные показатели отражают текущее состояние.')}</p>
      <div className="tiles metrics">
        {Object.entries(metrics).map(([k, v]) => (
          <div className="panel" key={k}>
            {k}
            <Metric value={v}/>
          </div>
        ))}
      </div>
      <div className="dashboard-charts">
      <Chart title={tr('Просмотры курсов')} items={groups(seen, (v) => names.get(v.course_id))} />
      <Chart
        title={tr('Категории по просмотрам')}
        items={groups(seen, (v) => cat(list.find((c) => c.id === v.course_id)?.category_id))}
      />
      <Chart title={tr('Средняя цена по категориям, сум')} items={means(list, cat)} />
      {admin && (
        <>
          <Chart title={tr('Поисковые запросы')} items={groups(period(search), (v) => v.query)} />
          <Chart
            title={tr('Без результатов')}
            items={groups(
              period(search).filter((r) => r.results_count === 0),
              (r) => r.query,
            )}
          />
        </>
      )}
      </div>
    </div>
  )
}
