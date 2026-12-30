import { m, useReducedMotion } from 'motion/react'
import { Link } from 'react-router-dom'
import { Check, Minus, HelpCircle } from 'lucide-react'
import { tr } from '../i18n'
import { factors, explain } from '../lib/factors'
import { price } from '../lib/places'
import Match from './Match'

export default function Decision({ items, prefs, report, label, link }) {
  const reduced = useReducedMotion()
  const personal = !!(
    prefs.subject.trim() ||
    prefs.max ||
    prefs.format ||
    prefs.schedule ||
    prefs.age ||
    items.some((c) => c.best?.distance != null)
  )
  return (
    <section className="decision">
      <header>
        <h2>{personal ? tr('Соответствие вашим критериям') : tr('Что для вас важно?')}</h2>
        <p>
          {personal
            ? tr('Это совпадение с запросом, а не оценка качества или прогноз успеха.')
            : tr('Укажите цель, бюджет или формат для расчёта совпадения.')}
        </p>
      </header>
      <div className="contenders">
        {items.map((c) => {
          const match = c.match
          const score = match.score
          const goals = match.facts.filter((f) => !['source', 'rating'].includes(f.key))
          const order = report.rank?.find((r) => r.id === c.key)
          const names = order ? [...order.reasons, ...order.limitations] : match.facts.map((f) => f.key)
          const facts = names.map((k) => match.facts.find((f) => f.key === k)).filter(Boolean)
          return (
            <article key={c.key}>
              <Link to={link(c)}>{label(c)} ↗</Link>
              <p>{price(c)}</p>
              {personal && (
                <div className="gauge">
                  <svg viewBox="0 0 100 100" aria-hidden="true">
                    <circle cx="50" cy="50" r="46" stroke="var(--rim)" />
                    <m.circle
                      key={score}
                      cx="50"
                      cy="50"
                      r="46"
                      stroke="var(--info)"
                      strokeLinecap="round"
                      initial={{ pathLength: reduced ? score / 100 : 0 }}
                      animate={{ pathLength: score / 100 }}
                      transition={{ duration: reduced ? 0 : 0.58, ease: 'easeOut' }}
                    />
                  </svg>
                  <b>{score == null ? '—' : score + '%'}</b>
                </div>
              )}
              {personal && (
                <small>
                  {tr('Известно критериев')} · {goals.filter((f) => f.value != null).length}/{goals.length}
                  {match.limited && ' · ' + tr('Мало данных')}
                </small>
              )}
              {personal && score == null && <small>{goals.some(f=>f.key==='budget'&&f.value==null)?tr('Уточните цену за выбранный период.'):tr('Недостаточно данных')}</small>}
              {personal &&
                [
                  [tr('Совпадает'), (f) => f.value != null && f.value >= 0.5, Check, 'yes'],
                  [tr('Расхождения'), (f) => f.value != null && f.value < 0.5, Minus, 'no'],
                  [tr('Нет данных'), (f) => f.value == null, HelpCircle, 'unknown'],
                ].map(([title, test, Icon, cls]) => {
                  const list = facts.filter(test)
                  return (
                    list.length > 0 && (
                      <p key={cls} className={cls}>
                        <Icon size={16} /> <b>{title}</b> · {list.map((f) => factors[f.key]).join(', ')}
                      </p>
                    )
                  )
                })}
              {personal && <Match match={match} />}
              <Link className="center-jump" to={'/centers/' + c.center_id}>
                {tr('Центр')} ↗
              </Link>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export function Verdict({ items, prefs, report, label, link }) {
  return (
    <section className="verdict">
      <h2>{tr('Как выбрать')}</h2>
      {report.advice && <p className="ai-advice">Gemini · {report.advice}</p>}
      {items.map((c) => {
        const row = report.rank?.find((r) => r.id === c.key)
        const detail = explain(c, prefs, row, items)
        const wins = Object.entries(report.nominations)
          .filter(([, ids]) => ids.includes(c.key))
          .map(
            ([k]) =>
              ({
                price: tr('Самый доступный'),
                distance: tr('Ближе всего'),
                rating: tr('Лучший внешний рейтинг'),
                match: tr('Лучшее соответствие'),
                reviews: tr('Отзывы ChooseCourse'),
                value: tr('Цена и соответствие'),
              })[k],
          )
        return (
          <div key={c.key}>
            <Link to={link(c)}>{label(c)} ↗</Link>
            <p>{wins.join(' · ')}</p>
            <p>{detail || tr('Для однозначной рекомендации недостаточно данных.')}</p>
          </div>
        )
      })}
    </section>
  )
}
