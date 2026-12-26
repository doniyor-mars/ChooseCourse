import { tr, locale } from '../i18n.js'
export function validPoint(p) {
  return Number.isFinite(p?.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p?.lon) && Math.abs(p.lon) <= 180
}

export function distance(a, b) {
  if (!validPoint(a) || !validPoint(b)) return null
  const rad = Math.PI / 180
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)))
}

export function meters(n) {
  if (!Number.isFinite(n)) return ''
  if (n < 1000) return Math.round(n) + tr(' м')
  return (n / 1000).toLocaleString(locale, { maximumFractionDigits: n < 10000 ? 1 : 0 }) + tr(' км')
}

export function locate() {
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext) return reject(new Error(tr('Для геолокации нужен HTTPS или localhost.')))
    if (!navigator.geolocation) return reject(new Error(tr('Браузер не поддерживает геолокацию.')))
    const errors = [
      tr('Геолокация недоступна.'),
      tr('Доступ к геолокации запрещён.'),
      tr('Местоположение недоступно.'),
      tr('Истекло время ожидания геолокации.'),
    ]
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const point = { lat: coords.latitude, lon: coords.longitude }
        if (validPoint(point)) resolve(point)
        else reject(new Error(errors[0]))
      },
      (e) => reject(new Error(errors[e.code] || errors[0])),
      { timeout: 10000, maximumAge: 60000, enableHighAccuracy: true },
    )
  })
}
