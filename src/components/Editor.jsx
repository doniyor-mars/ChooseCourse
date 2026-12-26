import {databasePrice,uzs} from '../lib/money'
import { caption } from '../lib/captions'
import { tr } from '../i18n.js'
import { lazy, Suspense, useState } from 'react'
import { Grid } from './Data'
import { useAccount, useAction, useRows, result, message } from '../lib/account'
import { columns, labels, options } from '../lib/fields'
import { supabase } from '../lib/supabase'
import { upload } from '../lib/media'
import { validPoint } from '../lib/geo'
import { reverse } from '../api/geoapify'
const Picker = lazy(() => import('./Picker'))
const required = [
  'name',
  'title',
  'city',
  'center_id',
  'slug',
  'price_status',
  'price_currency',
  'publication',
  'verification',
]
const numeric = ['lat', 'lon', 'price_min', 'price_max', 'rating', 'rating_count', 'seats']
export default function Editor({ table, center }) {
  const owner = !!center
  const { notify } = useAccount(),
    act = useAction()
  const [row, edit] = useState(null),
    [checked, check] = useState([]),
    [status, filter] = useState(''),
    [preview, show] = useState(false)
  const q = useRows(table, owner ? (table === 'centers' ? { id: center } : { center_id: center }) : {})
  const centers = useRows('centers'),
    categories = useRows('categories'),
    branches = useRows('branches'),
    districts = useRows('districts')
  const refs = {
    center_id: centers.data,
    category_id: categories.data,
    parent_id: categories.data,
    branch_id: branches.data?.filter((b) => b.center_id === row?.center_id),
    district_id: districts.data?.filter((d) => d.city === row?.city),
  }
  if (q.error) return <p>{message(q.error)}</p>
  if (!q.data) return <p>{tr('Загрузка…')}</p>
  const fields = [...columns[table].split(' '), 'publication'].filter(
    (k) =>
      !owner ||
      (!k.startsWith('rating') &&
        !['verification', 'center_id', 'publication', 'price_checked_at', 'price_status'].includes(k)),
  )
  const rows = q.data.filter((r) => !status || r.publication === status)
  const api = () => supabase.from(table)
  const set = (k, v) => {
    show(false)
    edit((old) => ({
      ...old,
      [k]: v,
      ...(k === 'city' ? { district_id: null } : k === 'center_id' ? { branch_id: null } : {}),
    }))
  }
  const values = () =>
    Object.fromEntries(fields.map((k) => [k, row[k] === '' || row[k] == null ? null : row[k]]))
  async function submit(e) {
    e.preventDefault()
    if (table === 'branches' && (point.lat !== null || point.lon !== null) && !validPoint(point))
      return notify(tr('Проверьте координаты'))
    if (table === 'courses') {
      const [min, max] = [row.price_min, row.price_max].map((v) => (v == null || v === '' ? null : uzs(v,2147483647)===null ? NaN : databasePrice(v)))
      if (
        [min, max].some((v) => v != null && (!Number.isInteger(v) || v < 0 || v > 2147483647)) ||
        (min != null && max != null && min > max)
      )
        return notify(tr('Проверьте диапазон цен'))
    }
    if (!preview) {
      show(true)
      return
    }
    const duplicate = q.data.some(
      (r) =>
        r.id !== row.id &&
        (r.name || r.title || r.address)?.trim().toLowerCase() ===
          (row.name || row.title || row.address)?.trim().toLowerCase(),
    )
    if (duplicate && !confirm(tr('Есть похожая запись. Сохранить?'))) return
    const patch = values()
    if(table==='categories'){
      patch.translations={...row.translations,ru:{name:row.name}}
      for(const code of ['uz','en'])patch.translations[code]={name:row.translations?.[code]?.name?.trim()||row.name}
    }
    if(table==='courses') {
      patch.price_min=databasePrice(row.price_min)
      patch.price_max=databasePrice(row.price_max)
    }
    if (!owner && e.nativeEvent.submitter?.value === 'publish') {
      patch.publication = 'published'
      if (table === 'centers') patch.verification = 'verified'
    }
    if (owner && !row.id) patch.center_id = center
    if (
      await act(() =>
        result(
          row.id
            ? api().update(patch).eq('id', row.id).select('id').single()
            : api().insert(patch).select('id').single(),
        ),
      )
    )
      edit(null)
  }
  const point = {
    lat: row?.lat == null || row.lat === '' ? null : Number(row.lat),
    lon: row?.lon == null || row.lon === '' ? null : Number(row.lon),
  }
  const start = (r) => {
    edit(r)
    show(false)
  }
  if (row)
    return (
      <form className="panel stack" onSubmit={submit}>
        <div className="row">
          <button className="action" type="button" onClick={() => edit(null)}>
            {tr('Отмена')}
          </button>
          <strong>{row.id ? tr('Редактирование') : tr('Новая запись')}</strong>
        </div>
        {table==='categories'&&['uz','en'].map(code=><label key={code}>{tr('Название')} · {code.toUpperCase()}<input required={!row.id} value={row.translations?.[code]?.name||''} onChange={e=>set('translations',{...row.translations,[code]:{name:e.target.value}})}/></label>)}
        {owner && <p>{tr('После сохранения запись станет черновиком до публикации администратором.')}</p>}
        {preview ? (
          <>
            <h2>{tr('Предпросмотр')}</h2>
            {fields.map((k) => (
              <p key={k}>
                {labels[k]} · {String(row[k] ?? '—')}
              </p>
            ))}
            <button type="button" onClick={() => show(false)}>
              {tr('Изменить')}
            </button>
          </>
        ) : (
          <div className="tiles">
            {fields.map((k) => {
              const props = {
                value: row[k] ?? '',
                required: required.includes(k),
                onChange: (e) => set(k, e.target.value),
              }
              return (
                <label key={k}>
                  {labels[k]}
                  {k in refs ? (
                    <select {...props} disabled={k === 'center_id' && !!row.id}>
                      <option value="">—</option>
                      {refs[k]
                        ?.filter((r) => k !== 'parent_id' || r.id !== row.id)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name || r.address || r.id}
                          </option>
                        ))}
                    </select>
                  ) : options[k] ? (
                    <select {...props}>
                      <option value="">—</option>
                      {options[k]
                        .filter((v) => !owner || v !== 'confirmed')
                        .map((v) => (
                          <option key={v} value={v}>
                            {caption(v)}
                          </option>
                        ))}
                    </select>
                  ) : ['logo', 'gallery'].includes(k) ? (
                    <>
                      <input
                        type="file"
                        disabled={!row.id}
                        multiple={k === 'gallery'}
                        accept="image/jpeg,image/png,image/webp"
                        onChange={async (e) => {
                          const files = Array.from(e.target.files)
                          try {
                            const urls = await Promise.all(files.map((file) => upload(file, row.id)))
                            set(k, k === 'logo' ? urls[0] : [...(row[k] || []), ...urls])
                          } catch (err) {
                            notify(message(err))
                          }
                        }}
                      />
                      {!row.id
                        ? tr('Сначала сохраните черновик')
                        : [].concat(row[k] || []).map((url, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => set(k, k === 'logo' ? null : row[k].filter((x) => x !== url))}
                            >
                              <img src={url} alt={tr('Удалить фото')} className="size-16 object-cover" />×
                            </button>
                          ))}
                    </>
                  ) : ['description', 'program', 'schedule'].includes(k) ? (
                    <textarea {...props} />
                  ) : (
                    <input
                      {...props}
                      type={
                        ['price_min','price_max'].includes(k) ? 'text' : numeric.includes(k)
                          ? 'number'
                          : k.endsWith('_at')
                            ? 'date'
                            : k === 'email'
                              ? 'email'
                              : k === 'website'
                                ? 'url'
                                : 'text'
                      }
                      inputMode={['price_min','price_max'].includes(k)?'numeric':undefined}
                      step={['lat', 'lon', 'rating'].includes(k) ? 'any' : 1}
                    />
                  )}
                </label>
              )
            })}
          </div>
        )}
        {!preview && table === 'branches' && (
          <Suspense fallback="…">
            <Picker point={point} pick={(p) => edit({ ...row, ...p })} />
            <button
              className="action"
              type="button"
              disabled={!validPoint(point)}
              onClick={async () => {
                try {
                  set('address', await reverse(point))
                } catch (e) {
                  notify(e.message)
                }
              }}
            >
              {tr('Определить адрес')}
            </button>
          </Suspense>
        )}
        <button className="primary">{preview ? tr('Сохранить') : tr('Предпросмотр')}</button>
        {preview && !owner && (
          <button type="submit" value="publish" className="action">
            {table === 'centers' ? tr('Подтвердить и опубликовать') : tr('Опубликовать сразу')}
          </button>
        )}
      </form>
    )
  return (
    <>
      <div className="row">
        {!(owner && table === 'centers') && (
          <button
            className="primary"
            onClick={() =>
              start({
                publication: 'draft',
                verification: 'pending',
                price_status: owner ? 'center_claimed' : 'auto_found',
                price_currency: 'UZS',
                city: 'Ташкент',
                center_id: center,
              })
            }
          >
            {tr('Добавить')}
          </button>
        )}
        <select
          aria-label={tr('Статус')}
          onChange={(e) => {
            filter(e.target.value)
            check([])
          }}
        >
          <option value="">{tr('Все')}</option>
          {options.publication.map((v) => (
            <option key={v} value={v}>
              {caption(v)}
            </option>
          ))}
        </select>
        {!owner &&
          !!checked.length &&
          options.publication.map((v) => (
            <button
              className="action"
              key={v}
              onClick={async () => {
                if (
                  confirm(tr('Применить ко всем выбранным записям?')) &&
                  (await act(() => result(api().update({ publication: v }).in('id', checked))))
                )
                  check([])
              }}
            >
              {caption(v)} · {checked.length}
            </button>
          ))}
      </div>
      <Grid
        rows={rows}
        fields={['id', ...fields]}
        actions={(r) => (
          <div className="stack">
            {!owner && (
              <input
                aria-label={tr('Выбрать запись')}
                type="checkbox"
                checked={checked.includes(r.id)}
                onChange={(e) =>
                  check(e.target.checked ? [...checked, r.id] : checked.filter((id) => id !== r.id))
                }
              />
            )}
            {(!owner || r.publication !== 'archived') && (
              <button onClick={() => start(r)}>{tr('Изменить')}</button>
            )}
            {!owner && r.publication === 'draft' && (
              <button
                onClick={() =>
                  confirm(tr('Удалить черновик?')) && act(() => result(api().delete().eq('id', r.id)))
                }
              >
                {tr('Удалить')}
              </button>
            )}
          </div>
        )}
      />
    </>
  )
}
