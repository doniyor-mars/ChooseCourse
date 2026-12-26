import { tr } from '../i18n.js'
import { validPoint } from '../lib/geo.js'

const key = import.meta.env?.VITE_GEOAPIFY_KEY
export const tiles = key
  ? 'https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=' + encodeURIComponent(key)
  : null

async function request(path, params, signal) {
  if (!key) throw new Error(tr('Ключ Geoapify не настроен.'))
  const url = new URL('https://api.geoapify.com/v1/' + path)
  url.search = new URLSearchParams({ ...params, apiKey: key })
  const timeout = AbortSignal.timeout(15000)
  let response
  try {
    response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
  } catch {
    throw new Error(timeout.aborted ? tr('Geoapify не ответил вовремя.') : tr('Нет связи с Geoapify.'))
  }
  if (response.status === 429) throw new Error(tr('Лимит Geoapify исчерпан. Попробуйте позже.'))
  if ([401, 403].includes(response.status)) throw new Error(tr('Geoapify отклонил ключ или домен.'))
  if (!response.ok)
    throw new Error(
      response.status === 400 && path === 'routing'
        ? tr('Маршрут недоступен. Измените точку или способ передвижения.')
        : tr('Сервис Geoapify недоступен.'),
    )
  return (await response.json()).features?.[0]
}

export async function detectCity(point, signal) {
  if (!validPoint(point)) throw new Error(tr('Укажите местоположение.'))
  const result = await request('geocode/reverse', { ...point, lang: 'ru' }, signal)
  return result?.properties?.city
}
export async function reverse(point) {
  const feature = await request('geocode/reverse', { lat: point.lat, lon: point.lon, lang: 'ru' })
  if (!feature?.properties?.formatted) throw Error(tr('Адрес не найден'))
  return feature.properties.formatted
}

export const modes = {
  walk: tr('Пешком'),
  drive: tr('На автомобиле'),
  bicycle: tr('На велосипеде'),
  transit: tr('Общественный транспорт'),
  approximated_transit: tr('Транспорт (приблизительно)'),
}

export function parseRoute(feature) {
  const { geometry, properties } = feature || {}
  const parts =
    geometry?.type === 'MultiLineString'
      ? geometry.coordinates
      : geometry?.type === 'LineString'
        ? [geometry.coordinates]
        : []
  const coords = parts.flat()
  if (
    coords.length < 2 ||
    coords.some((pair) => !Array.isArray(pair) || !validPoint({ lat: pair[1], lon: pair[0] })) ||
    ![properties?.distance, properties?.time].every((n) => Number.isFinite(n) && n >= 0)
  ) {
    throw new Error(tr('Маршрут не найден. Попробуйте другой способ передвижения.'))
  }
  return {
    line: parts.map((part) => part.map(([lon, lat]) => [lat, lon])),
    length: properties.distance,
    seconds: properties.time,
  }
}

export async function route(from, to, mode, signal) {
  if (!validPoint(from) || !validPoint(to) || !Object.hasOwn(modes, mode))
    throw new Error(tr('Проверьте точки и способ передвижения.'))
  const waypoints = [from, to].map((p) => [p.lat, p.lon].join(',')).join('|')
  return parseRoute(await request('routing', { waypoints, mode, format: 'geojson' }, signal))
}

export function links(a, b, mode) {
  const start = [a.lat, a.lon].join(',')
  const end = [b.lat, b.lon].join(',')
  const google = { walk: 'walking', drive: 'driving', bicycle: 'bicycling' }[mode] || 'transit'
  const yandex = { walk: 'pd', drive: 'auto', bicycle: 'bc' }[mode] || 'mt'
  return {
    'Google Maps':
      'https://www.google.com/maps/dir/?api=1&origin=' +
      start +
      '&destination=' +
      end +
      '&travelmode=' +
      google,
    [tr('Яндекс Карты')]: 'https://yandex.uz/maps/?mode=routes&rtext=' + start + '~' + end + '&rtt=' + yandex,
    [tr('2ГИС')]:
      'https://2gis.uz/directions/points/' + [a.lon, a.lat].join(',') + '%7C' + [b.lon, b.lat].join(','),
  }
}
