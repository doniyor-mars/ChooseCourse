// PostgreSQL integer columns. Keep an empty input distinct from a zero price.
export function uzs(input, limit = Number.MAX_SAFE_INTEGER) {
  const raw = String(input ?? '').replace(/\s/gu, '')
  if (!raw) return ''
  if (!/^\d{1,16}$/.test(raw) || Number(raw)>limit) return null
  return String(Number(raw))
}
export const grouped = value => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
export function databasePrice(input) {
  const value = uzs(input, 2147483647)
  if (value === null) throw new RangeError('UZS')
  return value === '' ? null : Number(value)
}
