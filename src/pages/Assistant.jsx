import { assistantHeaders } from '../lib/supabase'
import { confidential, injection } from '../lib/privacy'
import { explain } from '../lib/factors'
import { readEvents } from '../lib/stream'
import { caption } from '../lib/captions'
import { factors } from '../lib/factors'
import Match from '../components/Match'
import { matchScore, budgetStatus, provenRating } from '../lib/match'
import { language, tr } from '../i18n.js'
import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { Sparkles, Languages, CodeXml, Scale, BookOpen, Send, LocateFixed } from 'lucide-react'
import { extract, recommend } from '../lib/assistant'
import { useLibrary } from '../lib/library'
import { useAccount, useCatalog } from '../lib/account'
import { locate } from '../lib/geo'

import { price } from '../lib/places'
import { read, save } from '../lib/storage'
import CourseCard from '../components/CourseCard'
import Center from '../components/Center'
export default function Assistant() {
  const { user } = useAccount()
  return <Conversation key={user?.id || 'guest'} />
}
function Conversation() {
  const { data, isError, refetch } = useCatalog(),
    { comparison } = useLibrary(),
    { user, notify } = useAccount()
  const key = 'cc-chat-' + (user?.id || 'guest')
  const [mode, setMode] = useState('')
  const [progress, stream] = useState([])
  const [history, update] = useState(() => read(key, []))
  const [text, write] = useState(''),
    [busy, wait] = useState(false),
    [origin, point] = useState(null),
    [open, details] = useState(null)
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const ongoing = useRef(null)
  useEffect(() => () => ongoing.current?.abort(), [])
  async function ask(e) {
    e.preventDefault()
    if (!data || busy || ongoing.current || !text.trim()) return
    if (injection(text)) return notify(tr('Опишите направление, город или бюджет.'))
    if (confidential(text)) return notify(tr('Уберите контактные данные.'))
    const controller = new AbortController()
    ongoing.current = controller
    wait(true)
    stream([])
    setMode('')
    try {
    const parsed = extract(text, data)
    if (parsed.compare) {
      navigate('/compare')
      return
    }
    let advice = '', failure = '', clarify = false
    const previous = history[0]?.params
    const follow =
      previous &&
      !parsed.search &&
      !parsed.category &&
      (Object.values(parsed).some(Boolean) ||
        /^(а |и |только |а если|подешевле|and |what about|only |yana |faqat )/i.test(text.trim()))
    let params = follow
        ? { ...previous, ...Object.fromEntries(Object.entries(parsed).filter(([, v]) => v)) }
        : parsed,
      rank = [],
      ai = false
    if (import.meta.env.VITE_AI_ENABLED !== 'false' && !params.compare) {
      try {
        const res = await fetch('/api/assistant', {
          method: 'POST',
          body: JSON.stringify({
            task: 'search',
            text,
            lang: language,
            context: follow
              ? Object.fromEntries(
                  [
                    'search',
                    'category',
                    'district',
                    'city',
                    'max',
                    'age',
                    'format',
                    'goal',
                    'level',
                    'schedule',
                    'monthly',
                    'near',
                  ]
                    .filter((k) => previous[k])
                    .map((k) => [k, previous[k]]),
                )
              : undefined,
          }),
          headers: await assistantHeaders(),
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(33000)]),
        })
        if (!res.ok) throw Error(res.status === 429 ? 'quota' : 'rules')
        let json
        if (res.headers.get('content-type')?.includes('ndjson')) {
          json = { rank: [] }
          await readEvents(res.body, (event) => {
            if (event.mode) throw Error(event.mode)
            if (event.stage) setMode(event.stage)
            if (event.filters) json.filters = event.filters
            if (event.item) {
              json.rank.push(event.item)
              const c = data.items.find((c) => c.id === event.item.id)
              if (c) stream((old) => [...old, c.title])
            }
            if (event.done) {
              json.done = true
              json.advice = event.advice
              json.clarify = event.clarify
            }
          })
          if (!json.done) throw Error('stream')
        } else json = await res.json()
        if (!json.filters || !Array.isArray(json.rank) ||
          json.rank.some(r => !r?.id || (r.reasons && !Array.isArray(r.reasons)))) throw Error('rules')
        if (json.filters.category && !data.tree.has(Number(json.filters.category))) throw Error('stale')
        if (new Set(json.rank.map(r => r.id)).size !== json.rank.length ||
          json.rank.some(r => !data.items.some(c => c.id === r.id))) throw Error('stale')
        params = { ...parsed, ...json.filters }
        clarify = !!json.clarify
        advice = typeof json.advice === 'string' ? json.advice : ''
        if (params.category) params.search = ''
        for (const k of ['category', 'district', 'max', 'radius']) params[k] = String(params[k] || '')
        rank = json.rank
        ai = true
      } catch (err) {
        if (controller.signal.aborted) return
        failure = err.message === 'quota'
          ? tr('Лимит Gemini исчерпан. Повторите позже.')
          : tr('ИИ недоступен. Включён поиск по правилам.')
      }
    }
    if (controller.signal.aborted) return
    const unknown = !Object.values(params).some(Boolean)
    if (unknown) params.search = text.trim()
    const candidates = recommend(data, params, origin, comparison, rank)
    const found = clarify ? [] : ai ? candidates.filter(c => rank.some(r => r.id === c.id)) : candidates
    if (ai && !params.near) {
      const score = (c) => rank.findIndex((r) => r.id === c.id) + 1 || 999
      found.sort((a, b) => score(a) - score(b))
    }
    const rows = [{ text, params, ai, rank, advice, clarify, failure, ids: found.map((c) => c.id) }, ...history].slice(0, 10)
    update(rows)
    save(key, rows)
    write('')
    } catch {
      if (!controller.signal.aborted) notify(tr('Ошибка загрузки'))
    } finally {
      ongoing.current = null
      if (!controller.signal.aborted) wait(false)
    }
  }
  const last = history[0]
  const items =
    last && data
      ? recommend(data, last.params, origin, last.params.compare ? last.ids : comparison, last.rank)
          .filter((c) => last.ids.includes(c.id))
          .sort((a, b) => last.ids.indexOf(a.id) - last.ids.indexOf(b.id))
      : []
  const reasons = (c) => {
    const p = last.params
    const why = []
    const report = last.rank?.find((x) => x.id === c.id)
    const reason = report?.reason
    const valid = matchScore(c, p).facts
    for (const name of report?.reasons || []) {
      if (valid.some((f) => f.key === name && f.value >= 0.5)) why.push(factors[name])
    }
    if (reason === 'topic' && c.path.length) why.push(c.path.at(-1).name)
    if (reason === 'price') why.push(price(c))
    if (p.compare && items.length > 1) {
      const similar = items.every(
        (x) =>
          x.price_currency === c.price_currency && x.payment_period && x.payment_period === c.payment_period,
      )
      if (
        similar &&
        c.price_min != null &&
        c.price_min === Math.min(...items.map((x) => x.price_min ?? Infinity))
      )
        why.push(caption('lowest'))
      if (
        items.every((x) => provenRating(x.best) != null && x.best.rating_source === c.best?.rating_source) &&
        c.best.rating === Math.max(...items.map((x) => x.best.rating))
      )
        why.push(caption('best'))
    }
    if (budgetStatus(c, p) === true) why.push(caption('budgetMatch'))
    if (c.format) why.push(caption(c.format))
    if (c.age_group) why.push(caption(c.age_group))
    return why.join(' · ')
  }
  return (
    <main className="stack assistant-page">
      <h1 className="row">
        <Sparkles />
        ChooseCourse AI
      </h1>
      <p>{last?.ai ? 'Gemini · '+tr('ИИ с проверкой по каталогу') : last ? tr('Поиск по правилам') : tr('Опишите направление, город или бюджет.')}</p>
      <div className="row prompt-list">
        {[
          tr('Английский до 700 тысяч сум'),
          tr('Frontend вечером'),
          tr('Сравни выбранные курсы'),
          tr('Китайский для начинающих'),
        ].map((s,i) => {
          const Icon=[Languages,CodeXml,Scale,BookOpen][i]
          return (
          <button key={s} className="action" disabled={busy} onClick={() => write(s)}>
            <Icon size={20} aria-hidden="true"/>
            {s}
          </button>
        )})}
      </div>
      <form className="panel stack" onSubmit={ask}>
        <textarea
          required
          readOnly={busy}
          maxLength={500}
          aria-label={tr('Сообщение')}
          placeholder={tr('Что хотите изучать?')}
          value={text}
          onChange={(e) => write(e.target.value)}
        />
        <div className="row">
          <button className="primary" disabled={!data || busy}>
            <Send size={18} aria-hidden="true"/>
            {busy ? tr('Поиск…') : tr('Подобрать курсы')}
          </button>
          <button
            className="action"
            type="button"
            onClick={() =>
              locate()
                .then(point)
                .catch((e) => notify(e.message))
            }
          >
            <LocateFixed size={18} aria-hidden="true"/>
            {origin ? tr('Местоположение определено') : tr('Моё местоположение')}
          </button>
        </div>
      </form>
      <AnimatePresence initial={false}>
      {busy && (
        <m.div
          key="generating"
          role="status"
          className="assistant-progress"
          initial={{ opacity: 0, y: reduced ? 0 : 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0.01 : 0.2, ease: [0.23, 1, 0.32, 1] }}
        >
          <span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>{' '}
          {mode === 'recommend'
            ? tr('Подготовка рекомендации')
            : mode
              ? tr('Получение актуальных данных')
              : tr('Поиск…')}
          <progress aria-label={tr('Поиск…')} />
          {progress.length > 0 && <p>{progress.join(' · ')}</p>}
        </m.div>
      )}
      </AnimatePresence>
      {isError && <p role="alert">{tr('Ошибка загрузки')} <button className="action" onClick={()=>refetch()}>{tr('Попробовать снова')}</button></p>}
      {!!history.length && (
        <details>
          <summary>{tr('История диалогов')}</summary>
          <div className="stack">
            {history.map((h, i) => (
              <button
                key={i}
                className="history-item"
                onClick={() => {
                  write('')
                  const rows = [h, ...history.filter((x) => x !== h)]
                  update(rows)
                  save(key, rows)
                }}
              >
                {h.text}
              </button>
            ))}
            <button
              onClick={() => {
                update([])
                save(key, [])
              }}
            >
              {tr('Очистить')}
            </button>
          </div>
        </details>
      )}
      {last && (
        <>
          <m.p
            className="bubble"
            initial={{ opacity: 0, y: reduced ? 0 : 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0.01 : 0.22, ease: [0.23, 1, 0.32, 1] }}
          >{last.text}</m.p>
          {last.failure && <div className="row" role="alert">{last.failure}
            <button className="action" disabled={busy} onClick={()=>write(last.text)}>{tr('Изменить запрос')}</button>
          </div>}
          {!busy && last.ai && last.advice && items.length > 0 && <p className="ai-advice" role="status">{last.advice}</p>}
          {!last.params.search && !last.params.category && <p>{tr('Что хотите изучать?')}</p>}
          {!last.params.city && !last.params.near && <p>{tr('В каком городе искать?')}</p>}
          {!last.params.max && <p>{tr('Какой бюджет в месяц?')}</p>}
          <div className="row">
            {['list', 'map'].map((view) => (
              <Link
                className="action"
                key={view}
                to={
                  '/?' +
                  new URLSearchParams({
                    city: '',
                    ...Object.fromEntries(
                      Object.entries(last.params).filter(
                        ([k, v]) =>
                          v && ['city', 'category', 'search', 'max', 'district', 'age', 'format'].includes(k),
                      ),
                    ),
                    ...(view === 'map' ? { place: 'map' } : {}),
                  })
                }
              >
                {view === 'map' ? tr('На карте') : tr('Каталог')}
              </Link>
            ))}
          </div>
          {last.params.near && !origin && <p>{tr('Укажите местоположение и повторите поиск.')}</p>}
          {last.clarify ? <p>{tr('Опишите направление, город или бюджет.')}</p> : !items.length ? (
            <>
              <p>{tr('Подходящих курсов нет. Измените запрос или бюджет.')}</p>
              {last.params.category && <div className="row">
                {['district','max','format','age','city'].map(field=>{
                  if(!last.params[field])return null
                  const relaxed={...last.params,[field]:''}
                  if(field==='city')relaxed.district=''
                  const alternatives=recommend(data,relaxed,origin)
                  if(!alternatives.length)return null
                  const query=new URLSearchParams({city:relaxed.city||'',category:relaxed.category})
                  for(const k of ['district','max','age','format'])if(relaxed[k])query.set(k,relaxed[k])
                  return <Link className="action" key={field} to={'/courses?'+query}>
                    {tr('Каталог')} · − {{district:tr('Район'),max:tr('Бюджет'),format:tr('Формат'),age:tr('Возраст'),city:tr('Город')}[field]} · {alternatives[0].center}
                  </Link>
                })}
              </div>}
            </>
          ) : (
            <>
              <p>
                {last.params.near && origin ? tr('Сначала ближайшие') : tr('Подходят по параметрам каталога')}{' '}
                · {items.length}
              </p>
              {last.params.compare && <Link to="/compare">{tr('Открыть сравнение')}</Link>}
              <div className="tiles">
                {items.map((c) => (
                  <div key={c.id} className="stack">
                    <strong>{reasons(c)}</strong>
                    {last.ai && (
                      <p>
                        {explain(
                          c,
                          last.params,
                          last.rank?.find((r) => r.id === c.id),
                          items,
                        )}
                      </p>
                    )}
                    <Match match={matchScore(c, last.params)} />
                    <p>
                      {c.path.at(-1)?.name} · {price(c)} · {c.schedule || c.duration_text}
                    </p>
                    <CourseCard
                      course={c}
                      details={details}
                      show={(id) => navigate('/?city=&place=' + id)}
                    />
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {open && (
        <Center
          course={open}
          items={data.items}
          close={() => details(null)}
          show={(id) => navigate('/?city=&place=' + id)}
        />
      )}
    </main>
  )
}
