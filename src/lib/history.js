import { defaults, ages, formats } from './catalog.js'
import { uzs } from './money.js'

const options = {
  trial:['yes'],
  age: Object.keys(ages),
  format: Object.keys(formats),
  sort: ['relevance', 'cheap', 'expensive', 'rating', 'near'],
  radius: ['1', '3', '5', '10', '20'],
  rating: ['3', '4', '4.5', '4.8', '5'],
}

export function filtersFrom(input) {
  const result = { ...defaults }
  for (const field of Object.keys(result)) {
    let value = input?.[field]
    if (typeof value === 'string' && ['min', 'max'].includes(field)) value = uzs(value)
    if (typeof value !== 'string' || !value || value.length > 120) continue
    if (field === 'search' && sensitive(value)) continue
    if (options[field] && !options[field].includes(value)) continue
    if (
      ['category', 'district'].includes(field) &&
      (!/^\d{1,16}$/.test(value) || !Number.isSafeInteger(Number(value)))
    )
      continue
    result[field] = value
  }
  return result
}

export function historyEntry(filters, count) {
  const query = filters.search.trim().replace(/\s+/g, ' ')
  const clean = filtersFrom({ ...filters, search: query })
  return {
    id: JSON.stringify({ ...clean, search: query.toLowerCase() }),
    query,
    filters: clean,
    city_id: clean.city,
    results_count: count,
    created_at: new Date().toISOString(),
  }
}

export function remember(records, entry) {
  return [entry, ...records.filter((r) => r.id !== entry.id)].slice(0, 12)
}

export function sensitive(text) {
  return /@|(?:\d[\s()-]*){7}|(?:\d{1,3}\.){3}\d{1,3}|\d+\.\d+[,;\s]+-?\d+\.\d+/.test(text)
}
