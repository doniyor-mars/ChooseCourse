import { tr, localized } from '../i18n.js'
import { useQuery } from '@tanstack/react-query'
import { catalogClient } from '../lib/supabase'
import { readAll, centerFields } from '../api/courses'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLibrary } from '../lib/library'
import { useCatalog } from '../lib/account'
import { price } from '../lib/places'
import { HeartButton } from '../components/Save'
import { Heart } from 'lucide-react'
export default function Favorites() {
  const { favorites } = useLibrary()
  const { data, isLoading, isError } = useCatalog()
  const [kind, filter] = useState('')
  const [order, sort] = useState('time')
  const records = new Map()
  const directory = useQuery({
    queryKey: ['public-centers'],
    enabled: favorites.some((k) => !k.startsWith('course:')),
    queryFn: ({ signal }) => readAll(catalogClient, 'centers', centerFields, signal),
  })
  for (const c of directory.data || []) {
    const path = '/centers/' + c.id
    records.set('center:' + c.id, [localized(c).name, c.website, path])
    for (const b of c.branches || [])
      records.set('branch:' + b.id, [
        localized(c).name,
        [b.city, b.address].filter(Boolean).join(', '),
        path,
      ])
  }
  for (const c of data?.items || []) {
    records.set('course:' + c.id, [c.title, price(c), '/course/' + c.id])
    records.set('center:' + c.centers?.id, [c.center, c.centers?.website, '/centers/' + c.centers?.id])
    for (const b of c.centers?.branches || [])
      records.set('branch:' + b.id, [
        c.center,
        [b.district, b.address].filter(Boolean).join(', '),
        '/centers/' + c.centers.id,
      ])
  }
  const rows = favorites.filter((k) => k.startsWith(kind))
  if (order === 'name')
    rows.sort((a, b) => (records.get(a)?.[0] || '').localeCompare(records.get(b)?.[0] || ''))
  return (
    <main className="panel stack favorites-page">
      <h1>
        {tr('Избранное ·')} {favorites.length}
      </h1>
      <select aria-label={tr('Тип записи')} onChange={(e) => filter(e.target.value)}>
        <option value="">{tr('Все')}</option>
        <option value="course">{tr('Курсы')}</option>
        <option value="center">{tr('Центры')}</option>
        <option value="branch">{tr('Филиалы')}</option>
      </select>
      <select aria-label={tr('Сортировка')} onChange={(e) => sort(e.target.value)}>
        <option value="time">{tr('Сначала новые')}</option>
        <option value="name">{tr('По названию')}</option>
      </select>
      {isLoading || directory.isLoading
        ? tr('Загрузка…')
        : isError || directory.isError
          ? tr('Ошибка загрузки')
          : !rows.length
            ? <div className="empty-library"><Heart aria-hidden="true"/><h2>{tr('Здесь пока пусто')}</h2></div>
            : rows.map((k) => {
                const [type, id] = k.split(':')
                const row = records.get(k)
                return (
                  <div className="row" key={k}>
                    <HeartButton type={type} id={id} />
                    <b>{{ course: tr('Курс'), center: tr('Центр'), branch: tr('Филиал') }[type]}</b>
                    {row ? (
                      <Link to={row[2]}>
                        {row[0]} · {row[1]}
                      </Link>
                    ) : (
                      tr('Запись недоступна')
                    )}
                  </div>
                )
              })}
    </main>
  )
}
