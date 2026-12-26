import { comparisonKey } from './match.js'
import { createContext, useContext } from 'react'
import { read } from './storage.js'
import { filtersFrom, historyEntry, sensitive } from './history.js'
export const LibraryContext = createContext(null)
export const useLibrary = () => useContext(LibraryContext)
export const keys = { history: 'cc-history', favorites: 'cc-favorites', comparison: 'cc-comparison' }
export const local = () =>
  Object.fromEntries(Object.entries(keys).map(([key, name]) => [key, read(name, [])]))
export const merge = (left = {}, right = {}) => {
  const unique = (key, test) => [
    ...new Set([left, right].flatMap((x) => (Array.isArray(x[key]) ? x[key].filter(test) : []))),
  ]
  const history = unique(
    'history',
    (r) => typeof r?.query === 'string' && r.filters && !sensitive(r.filters.search || ''),
  )
  const clean = history.map((r) => ({
    ...historyEntry(filtersFrom(r.filters), Number(r.results_count)),
    created_at: r.created_at,
  }))
  return {
    history: clean.filter((v, i) => clean.findIndex((x) => x.id === v.id) === i).slice(0, 12),
    favorites: unique(
      'favorites',
      (x) => typeof x === 'string' && /^(course|center|branch):[\w-]+$/.test(x),
    ).slice(0, 500),
    comparison: unique('comparison', (x) => typeof x === 'string' && comparisonKey.test(x)).slice(0, 4),
  }
}
