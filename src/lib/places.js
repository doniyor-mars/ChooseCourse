import { tr, locale } from '../i18n.js'
import { validPoint } from './geo.js'

const statuses = {
  confirmed: tr('Подтверждено'),
  auto_found: tr('Найдено автоматически'),
  center_claimed: tr('Со слов центра'),
}

export function priceNote(course) {
  if (course.price_min == null && course.price_max == null) return ''
  return [
    course.price_checked_at && course.price_status === 'confirmed' ? null : statuses[course.price_status],
    course.price_checked_at &&
      tr('Проверено ') + new Date(String(course.price_checked_at).slice(0,10) + 'T12:00:00').toLocaleDateString(locale),
  ]
    .filter(Boolean)
    .join(' · ')
}

export function mapPlaces(results) {
  const groups = new Map()
  for (const course of results) {
    if (course.format === 'online') continue
    for (const branch of course.branches) {
      if (!validPoint(branch)) continue
      if (!groups.has(branch.id)) groups.set(branch.id, { ...branch, center: course.center, courses: [] })
      groups.get(branch.id).courses.push(course)
    }
  }
  return groups
}

export function price({ price_min: min, price_max: max, price_currency: currency, payment_period }) {
  if (min == null && max == null) return tr('Цена по запросу')
  const number = (value) => value.toLocaleString(locale)
  const amount =
    min === max
      ? number(min)
      : [min != null && tr('от ') + number(min), max != null && tr('до ') + number(max)]
          .filter(Boolean)
          .join(' ')
  const unit = { month: tr('месяц'), week: tr('неделя'), lesson: tr('занятие'), course: tr('курс') }[
    payment_period
  ]
  return amount + ' ' + (currency === 'UZS' ? tr('сум') : currency) + (unit ? ' / ' + unit : '')
}
