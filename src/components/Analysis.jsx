import { explain } from '../lib/factors'
import { gsap } from 'gsap'
import { useEffect, useRef } from 'react'
import { tr, locale } from '../i18n'
import { Mark } from './Directory'
import { factors } from '../lib/factors'
import { price } from '../lib/places'
import { meters } from '../lib/geo'
import { provenRating } from '../lib/directory'
import { ages, formats } from '../lib/catalog'
const phases = {
  fetch: tr('Получение актуальных данных'),
  cost: tr('Сравнение стоимости'),
  program: tr('Анализ программ обучения'),
  location: tr('Проверка расположения'),
  match: tr('Сопоставление с запросом'),
  recommend: tr('Подготовка рекомендации'),
}
const nominations = {
  reviews: tr('Отзывы ChooseCourse'),
  price: tr('Самый доступный'),
  distance: tr('Ближе всего'),
  rating: tr('Лучший внешний рейтинг'),
  match: tr('Лучшее соответствие'),
  value: tr('Соответствие за каждый сум'),
}
export default function Analysis({ state, cancel, items, prefs }) {
  const box = useRef()
  const previous = useRef(0)
  const step = Object.keys(phases).indexOf(state.stage) + 1
  useEffect(() => {
    if (!box.current) return
    const start = previous.current
    previous.current = step
    const media = gsap.matchMedia()
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const q = gsap.utils.selector(box.current)
      if (step) {
        gsap.from(q('.cc-mark'), { y: 4, opacity: 0.65, stagger: 0.07, duration: 0.24 })
        gsap.fromTo(
          q('.progress-line'),
          { scaleX: start / 6 },
          { scaleX: step / 6, duration: 0.28, ease: 'power2.out' },
        )
      } else if (state.done)
        gsap.from(q('section'), { opacity: 0, y: 10, duration: 0.32, stagger: 0.08, clearProps: 'all' })
    })
    return () => media.revert()
  }, [step, state.done])
  if (state.error) return <p role="alert">{state.error}</p>
  if (!step && !state.done) return null
  const label = (c) => [c.center, c.type === 'branch' ? c.best.address : c.title].filter(Boolean).join(' · ')
  const best =
    state.done && state.nominations.match.length === 1
      ? state.rank.find((r) => r.id === state.nominations.match[0])
      : null
  const winner = best && items.find((c) => c.key === best.id)
  const reasons = best?.reasons.filter((k) => {
    const v = best.match.facts.find((f) => f.key === k)?.value
    return state.rank.some((r) => {
      const other = r.match.facts.find((f) => f.key === k)?.value
      return other != null && other < v
    })
  })
  const programs = (c) => c.programs || [c.title]
  const low = state.done && state.nominations.price.length ? Math.min(...items.map((c) => c.price_min)) : null
  return (
    <div className="analysis stack" ref={box}>
      {step > 0 ? (
        <>
          <div className="row">
            {items.map((c) => (
              <Mark center={c.centers} key={c.key} />
            ))}
            <button className="action ml-auto" onClick={cancel}>
              {tr('Отменить')}
            </button>
          </div>
          <progress className="sr-only" max="6" value={step} />
          <div className="progress-line" style={{ transform: 'scaleX(' + step / 6 + ')' }} />
          <p role="status">
            {step} / 6 · {phases[state.stage]}
          </p>
          <ol className="phases">
            {Object.values(phases).map((title, i) => (
              <li key={title} aria-current={i === step - 1 ? 'step' : undefined} data-complete={i < step - 1}>
                {title}
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <h2 role="status">Gemini · {tr('Что повлияло на выбор')}</h2>
          {typeof state.advice === 'string' && state.advice && <p className="ai-advice">{state.advice}</p>}
          <details>
            <summary>{tr('Этапы анализа')}</summary>
            <ol>
              {Object.values(phases).map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ol>
          </details>
          {winner && (
            <div className="winner">
              <Mark center={winner.centers} />
              <div>
                <strong>
                  {label(winner)} · {best.match.score}/100
                </strong>
                {!!reasons.length && (
                  <p>
                    {tr('Выше по баллам благодаря этим критериям')} ·{' '}
                    {reasons.map((k) => factors[k]).join(', ')}
                  </p>
                )}
              </div>
            </div>
          )}
          {Object.entries(state.nominations).map(
            ([k, ids]) =>
              ids.length > 0 && (
                <p key={k}>
                  <b>{nominations[k]}</b> ·{' '}
                  {items
                    .filter((c) => ids.includes(c.key))
                    .map(label)
                    .join(', ')}
                </p>
              ),
          )}
          {!state.nominations.match.length && (
            <p>{tr('Для однозначной рекомендации недостаточно данных.')}</p>
          )}
          <div className="stack">
            {[
              [tr('Стоимость'),price],
              [tr('Формат'),c=>formats[c.format]],
              [tr('Продолжительность'),c=>c.duration_text],
              [tr('Возраст'),c=>ages[c.age_group]],
              [tr('Расписание'),c=>c.schedule],
              [tr('Адрес'),c=>c.best?.address],
              [tr('Преподаватели'),c=>c.teachers],
              [tr('Сертификат'),c=>c.certificate],
              [tr('Пробный урок'),c=>c.trial],
            ].map(([title,get])=>{
              const values=items.map(c=>get(c))
              if(new Set(values.filter(x=>x!=null&&x!=='')).size<2)return null
              return <p key={title}><strong>{title}</strong> · {values.map((v,i)=>label(items[i])+' — '+(v==null?'—':typeof v==='boolean'?v?tr('Да'):tr('Нет'):v)).join(' · ')}</p>
            })}
          </div>
          {items.map((c) => {
            const info = state.rank.find((r) => r.id === c.key)
            if (!info) return null
            const missing = [
              [tr('Продолжительность'), c.duration_text],
              [tr('Расписание'), c.schedule],
              [tr('Преподаватели'), c.teachers],
              [tr('Сертификат'), c.certificate],
              [tr('Пробный урок'), c.trial],
              [tr('Возраст'), c.age_group],
              [tr('Расстояние'), c.best?.distance],
              [tr('Стоимость'), c.price_min],
              [tr('Период оплаты'), c.payment_period],
            ].filter(([,v])=>v==null||v==='').map(([name])=>name)
            const list = (keys) =>
              keys
                .map((k) => {
                  const fact = info.match.facts.find((f) => f.key === k)
                  const detail = {
                    topic: prefs.subject,
                    budget: prefs.max && Number(prefs.max).toLocaleString() + ' UZS',
                    distance: meters(c.best?.distance),
                    schedule: c.schedule,
                    rating: c.summary?.review_count > 0 ? c.summary.center_rating : provenRating(c.best),
                  }[k]
                  return [factors[k], detail, fact?.value != null ? Math.round(fact.value * 100) + '%' : null]
                    .filter(Boolean)
                    .join(' · ')
                })
                .join(', ') || '—'
            const unique = programs(c).filter((p) => !items.some((x) => x !== c && programs(x).includes(p)))
            const source =
              c.sites?.find((s) => s.id === c.best?.id)?.source ||
              c.program_source ||
              c.best?.source_url ||
              c.centers?.official_source ||
              c.centers?.website
            return (
              <section key={c.key}>
                <strong>
                  {label(c)} ·{' '}
                  {info.match.score == null ? tr('Недостаточно данных') : info.match.score + '/100'}
                </strong>
                <p>
                  {price(c)} {c.programs?.length ? ' · ' + c.programs.join(', ') : ''}{' '}
                  {meters(c.best?.distance)}
                </p>
                {low != null && c.price_min > low && (
                  <p>
                    {tr('Разница с минимальной ценой')} · +{(c.price_min - low).toLocaleString()}{' '}
                    {c.price_currency}
                  </p>
                )}
                {c.programs?.length > 1 && !!unique.length && (
                  <p>
                    {tr('Только для этой программы')} · {unique.join(', ')}
                  </p>
                )}
                <div className="row">
                  {/^https:\/\//.test(source) && (
                    <a href={source} target="_blank" rel="noreferrer">
                      {tr('Сведения о программе')}
                    </a>
                  )}
                  {/^https:\/\//.test(c.price_source) && (
                    <a href={c.price_source} target="_blank" rel="noreferrer">
                      {tr('Цена проверена')} ·{' '}
                      {c.price_checked_at &&
                        new Date(c.price_checked_at).toLocaleDateString(locale, { timeZone: 'UTC' })}
                    </a>
                  )}
                </div>
                <p>{explain(c,prefs,info,items)}</p>
                {!!missing.length && <p>{tr('Нужно уточнить до записи')} · {missing.join(', ')}</p>}
                {!!info.reasons.length && (
                  <p>
                    {tr('Преимущества')} · {list(info.reasons)}
                  </p>
                )}
                {info.limitations.some((k) => info.match.facts.find((f) => f.key === k)?.value != null) && (
                  <p>
                    {tr('Ограничения')} ·{' '}
                    {list(
                      info.limitations.filter(
                        (k) => info.match.facts.find((f) => f.key === k)?.value != null,
                      ),
                    )}
                  </p>
                )}
                {info.match.facts.some((f) => f.value == null) && (
                  <p>
                    {tr('Нет данных')} ·{' '}
                    {list(info.match.facts.filter((f) => f.value == null).map((f) => f.key))}
                  </p>
                )}
              </section>
            )
          })}
        </>
      )}
    </div>
  )
}
