import Decision, { Verdict } from '../components/Decision'
import { assistantHeaders } from '../lib/supabase'
import { useMemo, useState, useRef, useEffect, lazy, Suspense } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { tr, language } from '../i18n'
import { useAccount, useCatalog } from '../lib/account'
import { useLibrary } from '../lib/library'
import { distance, locate, meters, validPoint } from '../lib/geo'
import { route } from '../api/geoapify'
import { readEvents } from '../lib/stream'
import { read, save } from '../lib/storage'
import { price } from '../lib/places'
import { ages, formats } from '../lib/catalog'
import { optionsFor, resolveOption, matchScore, budgetStatus, comparable, provenRating } from '../lib/match'
import { Mark } from '../components/Directory'
import Match from '../components/Match'
import { Sparkles, X } from 'lucide-react'
const Analysis = lazy(() => import('../components/Analysis'))
const names = { course: tr('Курсы'), branch: tr('Филиалы'), center: tr('Центры') }
const periods = { month: tr('месяц'), course: tr('курс'), lesson: tr('занятие'), week: tr('неделя') }
const label = (c) =>
  [
    c.center,
    c.type === 'branch' ? c.best?.address || c.branches[0].address : c.type === 'course' ? c.title : null,
  ]
    .filter(Boolean)
    .join(' · ')
const link = (c) =>
  c.type === 'center'
    ? '/centers/' + c.center_id
    : c.type === 'branch'
      ? '/branch/' + c.best.id
      : '/course/' + c.id
function Trip({ origin, b }) {
  const q = useQuery({
    queryKey: ['compare-walk', origin, b?.id],
    enabled: !!origin && validPoint(b),
    retry: false,
    gcTime: 0,
    queryFn: ({ signal }) => route(origin, b, 'walk', signal),
  })
  return q.data ? Math.ceil(q.data.seconds / 60) + ' ' + tr('мин') : q.isFetching ? tr('Загрузка…') : '—'
}
const display = (v) =>
  v == null || v === ''
    ? '—'
    : typeof v === 'boolean'
      ? v
        ? tr('Да')
        : tr('Нет')
      : typeof v === 'number'
        ? v.toLocaleString()
        : v
export default function Compare() {
  const { comparison, change, ready } = useLibrary(),
    { notify, user } = useAccount()
  const storage = 'cc-compare-settings-' + (user?.id || 'guest')
  const [replace, replacing] = useState(null)
  const [filter, search] = useState('')
  const trigger = useRef(null)
  const [params, navigate] = useSearchParams()
  const query = useCatalog()
  const [only, toggle] = useState(false),
    [origin, point] = useState(),
    [mode, setMode] = useState('course')
  const choice = useLocation().state?.choice
  const [prefs, set] = useState(() => ({
    ...{ subject: '', max: '', age: '', format: '', schedule: '', period: 'month' },
    ...(choice || read(storage, {})),
  }))
  const [state, update] = useState({})
  const request = useRef()
  useEffect(() => () => request.current?.abort(), [])
  const shared = params.has('ids')
  const ids = shared ? [...new Set(params.get('ids').split(',').filter(Boolean))].slice(0, 4) : comparison
  const options = useMemo(() => optionsFor(query.data?.items || []), [query.data])
  const available = [...options.values()].filter(
    (c) =>
      c.type === mode && !ids.includes(c.key) && label(c).toLowerCase().includes(filter.toLowerCase().trim()),
  )
  const items = ids.map((k) => resolveOption(options.get(k), prefs.subject, origin, distance)).filter(Boolean)
  for (const c of items) c.match = matchScore(c, { ...prefs, near: !!origin })
  const scope = JSON.stringify([ids, prefs, origin])
  const current =
    scope === state.scope && (!state.done || state.snapshot === query.dataUpdatedAt) ? state : {}
  const similar = comparable(items)
  const fixed =
    similar &&
    items.every(
      (c) =>
        c.price_min === c.price_max && c.price_status === 'confirmed' && c.price_checked_at && c.price_source,
    )
  const [expanded, expand] = useState(!choice)
  const cancel = () => {
    request.current?.abort()
    update({})
  }
  function modify(next) {
    cancel()
    replacing(null)
    search('')
    if (shared) navigate({ ids: next.join(',') }, { state: choice ? { choice: prefs } : null })
    else change('comparison', next)
  }
  function addOption(key) {
    modify(replace ? ids.map((id) => (id === replace ? key : id)) : [...ids, key])
  }
  function edit(name, value) {
    cancel()
    set({ ...prefs, [name]: value })
  }
  async function analyze() {
    cancel()
    const ctrl = new AbortController()
    request.current = ctrl
    const signal = AbortSignal.any([ctrl.signal, AbortSignal.timeout(35000)])
    const setState = (x) => {
      if (!ctrl.signal.aborted) update({ scope, ...x })
    }
    setState({ stage: 'fetch' })
    requestAnimationFrame(() => document.querySelector('.analysis')?.scrollIntoView({ block: 'nearest' }))
    try {
      const fresh = query.isStale ? await query.refetch({ throwOnError: true }) : query
      const opts = optionsFor(fresh.data.items)
      signal.throwIfAborted()
      const resolved = items.map((c) => resolveOption(opts.get(c.key), prefs.subject, origin, distance))
      if (resolved.some((c) => !c)) throw Error('missing')
      const distances = resolved.map((c) => c.best?.distance ?? null)
      const branchIds = resolved.map((c) => c.best?.id ?? null)
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: await assistantHeaders(),
        body: JSON.stringify({
          task: 'compare',
          lang: language,
          ids: items.map((c) => c.key),
          prefs,
          distances,
          branchIds,
        }),
        signal,
      })
      if (!res.ok) throw Error(res.status === 429 ? 'quota' : 'provider')
      const rank = []
      let result
      await readEvents(res.body, (event) => {
        if (event.mode) throw Error(event.mode)
        if (event.stage) setState({ stage: event.stage })
        if (event.item) rank.push(event.item)
        if (event.done) result = event
      })
      if (!result || rank.length !== items.length || !items.every((c) => rank.some((r) => r.id === c.key)))
        throw Error('provider')
      if (
        !Array.isArray(result.nominations?.match) ||
        !Array.isArray(result.nominations.price) ||
        Object.values(result.nominations).some(
          (v) => !Array.isArray(v) || v.some((id) => !items.some((c) => c.key === id)),
        ) ||
        rank.some(
          (r) => !Array.isArray(r.match?.facts) || !Array.isArray(r.reasons) || !Array.isArray(r.limitations),
        )
      )
        throw Error('provider')
      if (!ctrl.signal.aborted) {
        expand(false)
        requestAnimationFrame(() => document.querySelector('.decision')?.scrollIntoView({ block: 'start' }))
      }
      setState({ ...result, rank, snapshot: fresh.dataUpdatedAt })
    } catch (e) {
      setState({
        error:
          e.message === 'quota'
            ? tr('Лимит Gemini исчерпан. Повторите позже.')
            : tr('Анализ недоступен. Таблица сохранена.'),
      })
    }
  }
  if (query.isError && !query.data)
    return (
      <p role="alert">
        {tr('Ошибка загрузки')}{' '}
        <button className="action" onClick={() => query.refetch()}>
          {tr('Попробовать снова')}
        </button>
      </p>
    )
  if (!query.data) return <p role="status">{tr('Загрузка…')}</p>
  const rows = [
    [tr('Центр'), (c) => c.center],
    [tr('Программа'), (c) => c.programs?.join(', ') || c.program || c.title],
    fixed ? [tr('Стоимость'), (c) => c.price_min, 'min', (_, c) => price(c)] : [tr('Стоимость'), price],
    ...(!fixed && items.some((c) => c.price_min != null || c.price_max != null)
      ? [
          [tr('Минимум'), (c) => c.price_min, null],
          [tr('Максимум'), (c) => c.price_max, null],
        ]
      : []),
    [tr('Бюджет'), (c) => budgetStatus(c, prefs)],
    [
      tr('Цель'),
      (c) => {
        const v = c.match.facts.find((x) => x.key === 'topic')?.value
        return v == null ? null : Boolean(v)
      },
    ],
    [tr('Продолжительность'), (c) => c.duration_text],
    [tr('Формат'), (c) => formats[c.format]],
    [tr('Расписание'), (c) => c.schedule],
    [tr('Возраст'), (c) => ages[c.age_group]],
    [tr('Преподаватели'), (c) => (Array.isArray(c.teachers) ? c.teachers.join(', ') : c.teachers)],
    [tr('Пробный урок'), (c) => c.trial],
    [tr('Сертификат'), (c) => c.certificate],
    [tr('Отзывы ChooseCourse'), (c) => c.summary?.center_rating, 'max'],
    [tr('Оценок'), (c) => c.summary?.review_count],
    [
      tr('Внешний рейтинг'),
      (c) => provenRating(c.best),
      items.every((c) => c.best?.rating_source === items[0].best?.rating_source) ? 'max' : null,
    ],
    [
      tr('Источник рейтинга'),
      (c) =>
        c.best?.rating_source &&
        [c.best.rating_source, c.best.rating_count, c.best.rating_checked_at].join(' · '),
    ],
    [tr('Адрес'), (c) => [c.best?.city, c.best?.address].filter(Boolean).join(', ')],
    [tr('Расстояние'), (c) => c.best?.distance, 'min', (v) => meters(v) || '—'],
    [tr('Пешком'), (c) => c.best?.id, null, (_, c) => <Trip origin={origin} b={c.best} />],
    [tr('Цена проверена'), (c) => c.price_checked_at],
    [
      tr('Источник'),
      (c) =>
        c.price_source ||
        c.program_source ||
        c.best?.source_url ||
        c.centers?.official_source ||
        c.centers?.website,
      null,
      (url) =>
        /^https?:\/\//.test(url) ? (
          <a href={url} target="_blank" rel="noreferrer">
            {url}
          </a>
        ) : (
          '—'
        ),
    ],
    [
      'AI Match Score',
      (c) => (c.match.limited ? null : c.match.score),
      'max',
      (_, c) => <Match match={c.match} />,
    ],
  ]
  const highlights = rows.flatMap(([name, get, how]) => {
    const values = items.map(get)
    if (!how || !values.every(Number.isFinite) || new Set(values).size < 2) return []
    const target = Math[how](...values)
    return [
      {
        name,
        how,
        winners: items
          .filter((_, i) => values[i] === target)
          .map(label)
          .join(' · '),
      },
    ]
  })
  return (
    <main className="stack compare-page">
      <h1>
        {tr('Сравнение вариантов')} <small>{items.length}/4</small>
      </h1>
      {items.length < 2 && (
        <div className="compare-start">
          <p>{tr('Добавьте варианты и укажите, что для вас важно.')}</p>
          <Link to="/ai">
            <Sparkles size={18} />
            {tr('Подобрать с AI')}
          </Link>
        </div>
      )}
      {choice && (
        <div className="from-chat">
          <Sparkles size={18} />
          <span>
            {tr('Из диалога')} ·{' '}
            {[
              prefs.subject,
              prefs.max && Number(prefs.max).toLocaleString() + ' UZS',
              formats[prefs.format],
              ages[prefs.age],
              prefs.schedule && tr('Вечером'),
            ]
              .filter(Boolean)
              .join(' · ') || tr('Варианты и параметры')}
          </span>
        </div>
      )}
      <div className="lineup">
        {items.map((c) => (
          <div key={c.key}>
            <Mark center={c.centers} />
            <Link to={link(c)}>{label(c)}</Link>
            <button
              onClick={() => {
                expand(true)
                search('')
                replacing(c.key)
                requestAnimationFrame(() => document.querySelector('.compare-picker input')?.focus())
              }}
            >
              {tr('Заменить')}
            </button>
            <button
              aria-label={tr('Убрать из сравнения') + ' ' + label(c)}
              onClick={() => modify(ids.filter((k) => k !== c.key))}
            >
              <X size={18} />
            </button>
          </div>
        ))}
      </div>
      <div className="panel stack">
        {items.length >= 2 && (
          <button
            type="button"
            className="edit-comparison"
            aria-expanded={expanded}
            aria-controls="compare-options"
            onClick={() => expand(!expanded)}
          >
            {tr('Варианты и параметры')} <span aria-hidden="true">{expanded ? '−' : '+'}</span>
          </button>
        )}
        <div id="compare-options" hidden={!expanded && items.length >= 2}>
          <div className="row group-by">
            {Object.entries(names).map(([k, name]) => (
              <button
                key={k}
                aria-pressed={mode === k}
                onClick={() => {
                  setMode(k)
                  search('')
                }}
              >
                {name}
              </button>
            ))}
          </div>
          {replace && options.has(replace) && (
            <p>
              {tr('Заменить')} · {label(options.get(replace))}{' '}
              <button onClick={() => replacing(null)}>{tr('Отменить')}</button>
            </p>
          )}
          <div className="compare-picker">
            <input
              className="scope-select"
              type="search"
              placeholder={tr('Поиск по каталогу')}
              aria-label={tr('Поиск по каталогу')}
              value={filter}
              onChange={(e) => search(e.target.value)}
            />
            <select
              className="scope-select grow"
              aria-label={tr('Добавить к сравнению')}
              value=""
              disabled={(!replace && ids.length >= 4) || !available.length}
              onChange={(e) => addOption(e.target.value)}
            >
              <option value="" disabled>
                {tr('Добавить к сравнению')} · {available.length}
              </option>
              {available.map((c) => (
                <option value={c.key} key={c.key}>
                  {label(c)}
                </option>
              ))}
            </select>
            <button
              className="action"
              onClick={() =>
                locate()
                  .then((o) => {
                    cancel()
                    point(o)
                  })
                  .catch((e) => notify(e.message))
              }
            >
              {tr('Рассчитать расстояние')}
            </button>
          </div>
          {filter.trim() && (replace || ids.length < 4) && (
            <div className="option-preview">
              {!available.length && <p role="status">{tr('Нет результатов')}</p>}
              {available.slice(0, 3).map((c) => (
                <button key={c.key} onClick={() => addOption(c.key)}>
                  <Mark center={c.centers} />
                  <span>
                    {label(c)}
                    {c.type === 'course' && <small>{price(c)}</small>}
                  </span>
                  <b aria-hidden="true">+</b>
                </button>
              ))}
            </div>
          )}
          <div className="compare-form">
            <label>
              {tr('Цель')}
              <input
                maxLength={80}
                placeholder={tr('Английский')}
                value={prefs.subject}
                onChange={(e) => edit('subject', e.target.value)}
              />
            </label>
            <label>
              {tr('Бюджет')} · UZS
              <input
                inputMode="numeric"
                maxLength="9"
                value={prefs.max}
                onChange={(e) => {
                  if (/^\d*$/.test(e.target.value)) edit('max', e.target.value)
                }}
              />
            </label>
            {[
              [tr('Период оплаты'), 'period', periods],
              [tr('Возраст'), 'age', ages],
              [tr('Формат'), 'format', formats],
              [tr('Расписание'), 'schedule', { evening: tr('Вечером') }],
            ].map(([name, key, values]) => (
              <label key={key}>
                {name}
                <select value={prefs[key]} onChange={(e) => edit(key, e.target.value)}>
                  {key !== 'period' && <option value="">—</option>}
                  {Object.entries(values).map(([k, v]) => (
                    <option value={k} key={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </div>
        <div className="row">
          <button
            className="primary"
            ref={trigger}
            onClick={analyze}
            disabled={items.length < 2 || !!current.stage}
          >
            <Sparkles size={17} />
            {tr('Сравнить с AI')}
          </button>
          <label>
            <input type="checkbox" checked={only} onChange={() => toggle(!only)} /> {tr('Только различия')}
          </label>
          <button
            className="action"
            disabled={!ready || items.length < 2}
            onClick={() => {
              change(
                'comparison',
                items.map((c) => c.key),
              )
              navigate({})
              if (save(storage, prefs)) notify(tr('Параметры сохранены в браузере'))
            }}
          >
            {tr('Сохранить сравнение')}
          </button>
          <button
            className="action"
            disabled={items.length < 2}
            onClick={() => {
              const url = location.origin + '/compare?ids=' + items.map((c) => c.key).join(',')
              navigator.clipboard
                ?.writeText(url)
                .then(() => notify(tr('Ссылка скопирована')))
                .catch(() => notify(url)) || notify(url)
            }}
          >
            {tr('Поделиться')}
          </button>
        </div>
      </div>
      {items.length < 2 && <Link to="/courses">{tr('Выберите от двух до четырёх вариантов.')}</Link>}
      {ids.length > items.length && (
        <button onClick={() => modify(items.map((c) => c.key))}>{tr('Убрать недоступные варианты')}</button>
      )}
      {items.length > 1 && !similar && (
        <p>{tr('Цены нельзя сравнить напрямую. Проверьте валюту, период оплаты и наличие цены.')}</p>
      )}
      {items.some((c) => c.type !== 'course') && (
        <p>
          {tr(
            'Для филиала учитываются только подтверждённые программы. Диапазон цен показан за одинаковый период оплаты.',
          )}
        </p>
      )}
      {items.length >= 2 && <Decision {...{ items, prefs, label, link }} report={current} />}
      {current.scope && (
        <Suspense fallback={<p>{tr('Загрузка…')}</p>}>
          <Analysis
            state={current}
            items={items}
            prefs={prefs}
            cancel={() => {
              cancel()
              requestAnimationFrame(() => trigger.current?.focus())
            }}
          />
        </Suspense>
      )}

      {highlights.length > 0 && (
        <div className="comparison-facts">
          {highlights.map(({ name, how, winners }) => (
            <div key={name}>
              <small>
                {name} · {how === 'min' ? tr('Минимум') : tr('Максимум')}
              </small>
              <strong>{winners}</strong>
            </div>
          ))}
        </div>
      )}
      {items.length > 1 && (
        <section className="criteria">
          <h2>{tr('По критериям')}</h2>
          {rows.slice(1, -1).map(([name, get, how, render]) => {
            const values = items.map(get)
            if (only && new Set(values).size === 1) return null
            const complete = values.every((v) => v != null && v !== '')
            const equal = complete && new Set(values).size === 1
            const ranked = how && values.every(Number.isFinite) && !equal
            return (
              <details key={name} open={ranked || undefined}>
                <summary>
                  {name}
                  <small>
                    {!complete
                      ? tr('Мало данных')
                      : equal
                        ? tr('Равны')
                        : ranked
                          ? tr('Есть преимущество')
                          : tr('Различия')}
                  </small>
                </summary>
                {items.map((c, i) => {
                  const v = values[i]
                  const win = ranked && v === Math[how](...values)
                  const lose = ranked && v === Math[how === 'min' ? 'max' : 'min'](...values)
                  return (
                    <div key={c.key} className={win ? 'yes' : lose ? 'no' : ''}>
                      <span>{label(c)}</span>
                      <b>
                        {v == null || v === '' ? tr('Нет данных') : render ? render(v, c) : display(v)}{' '}
                        {win
                          ? '✓ ' + (how === 'min' ? tr('Минимум') : tr('Максимум'))
                          : lose
                            ? '− ' + (how === 'min' ? tr('Максимум') : tr('Минимум'))
                            : ''}
                      </b>
                    </div>
                  )
                })}
              </details>
            )
          })}
        </section>
      )}
      {!!items.length && (
        <details className="full-data" open={!!current.error}>
          <summary>{tr('Все характеристики')}</summary>
          <div
            className="compare-scroll"
            data-count={items.length}
            tabIndex="0"
            role="region"
            aria-label={tr('Сравнение вариантов')}
          >
            <table>
              <thead>
                <tr>
                  <th>{tr('Параметры')}</th>
                  {items.map((c) => (
                    <th scope="col" key={c.key}>
                      <div className="row justify-between">
                        <Mark center={c.centers} />
                        <button
                          aria-label={tr('Убрать из сравнения') + ' ' + label(c)}
                          onClick={() => modify(ids.filter((k) => k !== c.key))}
                        >
                          <X size={19} />
                        </button>
                      </div>
                      <Link to={link(c)}>{label(c)}</Link>
                      <small className="compare-amount">{price(c)}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([name, get, how, render]) => {
                  const values = items.map(get)
                  if (only && new Set(values).size < 2) return null
                  const best =
                    how && values.every(Number.isFinite) && new Set(values).size > 1
                      ? Math[how](...values)
                      : null
                  const worst = best == null ? null : Math[how === 'min' ? 'max' : 'min'](...values)
                  return (
                    <tr key={name}>
                      <th scope="row">{name}</th>
                      {items.map((c, i) => {
                        const status =
                          best == null ? '' : values[i] === best ? 'good' : values[i] === worst ? 'bad' : ''
                        return (
                          <td key={c.key} className={status}>
                            {render ? render(values[i], c) : display(values[i])}
                            {status && (
                              <small className="difference">
                                {status === 'good' ? '✓ ' : '− '}
                                {(status === 'good') === (how === 'min') ? tr('Минимум') : tr('Максимум')}
                              </small>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </details>
      )}
      {current.done && <Verdict {...{ items, prefs, label, link }} report={current} />}
    </main>
  )
}
