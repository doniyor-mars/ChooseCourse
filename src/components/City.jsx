import { tr } from '../i18n.js'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { detectCity } from '../api/geoapify'

export default function City({ cities, city, choose, origin }) {
  const [search, setSearch] = useState('')
  const lookup = useQuery({
    queryKey: ['city', origin],
    enabled: false,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) => (await detectCity(origin, signal)) || '',
  })
  const match = cities.find((name) => name.toLowerCase() === lookup.data?.toLowerCase())
  return (
    <details className="city relative">
      <summary className="action cursor-pointer">
        {tr('Город ·')} {city || tr('Все города')}
      </summary>
      <div className="absolute left-0 z-20 grid max-h-80 w-64 gap-2 overflow-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3 shadow-lg">
        <input
          type="search"
          aria-label={tr('Поиск города')}
          placeholder={tr('Поиск города')}
          className="min-w-0 rounded-lg border p-2"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {['', ...cities.filter((name) => name.toLowerCase().includes(search.trim().toLowerCase()))].map(
          (name) => (
            <button
              key={name}
              className="action"
              onClick={(e) => {
                choose(name)
                setSearch('')
                e.currentTarget.closest('details').open = false
              }}
            >
              {name || tr('Все города')}
            </button>
          ),
        )}
        {origin && (
          <button onClick={() => lookup.refetch()} disabled={lookup.isFetching}>
            {tr('Определить через Geoapify')}
          </button>
        )}
        {lookup.isFetching && tr('Определяем город…')}
        {lookup.error?.message}
        {lookup.isSuccess &&
          (match ? (
            <button onClick={() => choose(match)}>
              {tr('Выбрать город ·')} {match}
            </button>
          ) : (
            tr('Город не найден в справочнике.')
          ))}
      </div>
    </details>
  )
}
