import { tr } from '../i18n.js'
export const dates = (items, start, end) =>
  items.filter(
    (x) =>
      x.created_at &&
      (!start || new Date(x.created_at) >= new Date(start + 'T00:00:00')) &&
      (!end || new Date(x.created_at) <= new Date(end + 'T23:59:59.999')),
  )
export function groups(rows, get) {
  const counts = new Map()
  for (const row of rows) {
    const k = get(row)
    if (k) counts.set(k, (counts.get(k) || 0) + 1)
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 10)
}
export function freshness(c, settings, now = Date.now()) {
  const days = c.price_checked_at ? (now - Date.parse(c.price_checked_at)) / 86400000 : Infinity
  if (days > (settings?.stale_days ?? 90)) return tr('Устарело')
  if (days > (settings?.fresh_days ?? 30)) return tr('Требует обновления')
  return c.price_status === 'center_claimed' ? tr('Подтверждено центром') : tr('Недавно проверено')
}
export function means(courses, name) {
  const values = new Map()
  for (const c of courses) {
    if (c.price_currency !== 'UZS' || c.price_min == null || c.price_max == null) continue
    const k = name(c.category_id) + ' · ' + (c.payment_period || '—')
    const row = values.get(k) || [0, 0]
    values.set(k, [row[0] + (c.price_min + c.price_max) / 2, row[1] + 1])
  }
  return [...values].map(([k, [s, n]]) => [k, Math.round(s / n)])
}
