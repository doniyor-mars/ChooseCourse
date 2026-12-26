import { uzs } from './money.js'
import { columns, options } from './fields.js'
import { validPoint, distance } from './geo.js'
const clean = (s) =>
  String(s ?? '')
    .trim()
    .replace(/\s+/g, ' ')
const norm = (s) =>
  clean(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
const phone = (s) => norm(s).slice(-9)
function host(s) {
  if (!s) return ''
  try {
    return new URL(s).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}
export function duplicates(a, b) {
  return Boolean(
    ['title', 'name', 'address'].some((k) => norm(a[k]) && norm(a[k]) === norm(b[k])) ||
    (phone(a.phone) && phone(a.phone) === phone(b.phone)) ||
    (host(a.website) && host(a.website) === host(b.website)) ||
    (validPoint(a) && validPoint(b) && distance(a, b) < 30),
  )
}
export function normalize(table, raw, existing = []) {
  if (!Array.isArray(raw) || raw.length > 500 || !raw.length) throw Error('format')
  const seen = [...existing]
  return raw.map((input) => {
    const row = {}
    let invalid = false
    for (const key of columns[table].split(' ')) {
      if (input[key] == null || !clean(input[key])) continue
      let value = clean(input[key])
      if (key==='price_min'||key==='price_max') {
        const amount=uzs(value,2147483647)
        if(amount===null){invalid=true;continue}
        value=Number(amount)
      } else if (['rating', 'rating_count', 'seats', 'lat', 'lon'].includes(key)) {
        value = Number(value.replaceAll(' ', '').replace(',', '.'))
        if (!Number.isFinite(value)) invalid = true
      }
      if (['website', 'logo'].includes(key) && !/^https:\/\//i.test(value)) invalid = true
      if (key === 'gallery') value = Array.isArray(input[key]) ? input[key] : value.split('|')
      if (options[key] && !options[key].includes(value)) invalid = true
      row[key] = value
    }
    if (table === 'centers') row.verification = 'pending'
    if (table === 'courses') {
      row.price_currency ||= 'UZS'
      row.price_status = 'auto_found'
    }
    const req = {
      centers: ['name'],
      branches: ['center_id', 'city'],
      courses: ['center_id', 'title'],
      categories: ['name', 'slug'],
      districts: ['city', 'name'],
    }
    if (
      req[table].some((k) => !row[k]) ||
      row.price_min < 0 ||
      row.price_max < 0 ||
      row.price_min > row.price_max ||
      ((row.lat != null || row.lon != null) && !validPoint(row))
    )
      invalid = true
    if (
      seen.some(
        (r) =>
          (table === 'categories' && r.slug === row.slug) ||
          (table === 'districts' && r.city === row.city && r.name === row.name),
      )
    )
      invalid = true
    if ([row.price_min, row.price_max].some((v) => v != null && (!Number.isInteger(v) || v > 2147483647)))
      invalid = true
    const duplicate = seen.some((r) => duplicates(r, row))
    if (!invalid) seen.push(row)
    return { row, invalid, duplicate }
  })
}
export function safeCell(value) {
  const s = Array.isArray(value) ? value.join('|') : String(value ?? '')
  return /^[\s]*[=+@-]/.test(s) && !Number.isFinite(Number(s)) ? "'" + s : s
}
