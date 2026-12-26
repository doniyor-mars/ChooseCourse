import { matchScore, comparable } from './match.js'
import { tr } from '../i18n.js'
export const factors = {
  topic: tr('Курс'),
  goal: tr('Цель'),
  budget: tr('Бюджет'),
  distance: tr('Расстояние'),
  rating: tr('Рейтинг'),
  format: tr('Формат'),
  schedule: tr('Расписание'),
  level: tr('Уровень'),
  age: tr('Возраст'),
  source: tr('Источник'),
}
// Gemini prioritizes the evidence. Render only claims verified against current rows.
export function explain(c, p, report, items = []) {
  if (!Array.isArray(report?.reasons) || !Array.isArray(report?.limitations)) return ''
  const facts = c.match?.facts || matchScore(c, p).facts
  const value = (k) => facts.find((f) => f.key === k)?.value
  const sentences = []
  const money = (n) => Number(n).toLocaleString() + ' UZS.'
  for (const k of new Set([...report.reasons, ...report.limitations])) {
    const v = value(k)
    if (k === 'budget') {
      if (v == null) sentences.push(tr('Уточните цену за выбранный период.'))
      else if (!v)
        sentences.push(tr('Минимальная цена превышает бюджет на') + ' ' + money(c.price_min - Number(p.max)))
      else if (c.price_max === c.price_min && c.price_max < Number(p.max))
        sentences.push(tr('При указанной цене останется') + ' ' + money(Number(p.max) - c.price_max))
      else sentences.push(tr('Цена укладывается в бюджет.'))
    }
    if (k === 'age')
      sentences.push(v ? tr('Возрастная группа подходит.') : tr('Проверьте ограничения по возрасту.'))
    if (k === 'schedule')
      sentences.push(v ? tr('В расписании есть вечерние занятия.') : tr('Уточните наличие вечерней группы.'))
    if (k === 'format' && v) sentences.push(tr('Формат занятий соответствует запросу.'))
    if (k === 'topic' && v != null)
      sentences.push(
        v
          ? tr('Программа соответствует выбранному направлению.')
          : tr('В списке программ нет точного совпадения с вашей целью.'),
      )
  }
  if (
    comparable(items) &&
    items.every(
      (x) =>
        x.price_currency === 'UZS' &&
        x.price_min === x.price_max &&
        x.price_status === 'confirmed' &&
        x.price_checked_at &&
        x.price_source,
    )
  ) {
    const diff = c.price_min - Math.min(...items.map((x) => x.price_min))
    if (diff > 0)
      sentences.push(tr('Разница с самой низкой ценой за тот же период составляет') + ' ' + money(diff))
  }
  const missing = facts
    .filter((f) => f.value == null && !['age', 'schedule', 'budget'].includes(f.key))
    .map((f) => factors[f.key])
  if (missing.length)
    sentences.push(tr('Нужно уточнить до записи') + ' — ' + missing.join(', ').toLowerCase() + '.')
  return sentences.join(' ') || tr('Не удалось подтвердить все условия.')
}
