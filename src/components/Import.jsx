import { caption } from '../lib/captions'
import { tr } from '../i18n.js'
import { useState } from 'react'
import { columns } from '../lib/fields'
import { normalize, safeCell } from '../lib/import'
import { useRows, result, useAction, useAccount } from '../lib/account'
import { supabase } from '../lib/supabase'
import { Grid } from './Data'
import Papa from 'papaparse'
function convert(matrix) {
  const [keys, ...rows] = matrix
  return rows.map((row) => Object.fromEntries(keys.map((k, i) => [k, row[i]])))
}
async function parse(file, url) {
  if (file?.size > 5000000) throw Error('size')
  if (file?.name.endsWith('.xlsx'))
    return convert(await (await import('read-excel-file/browser')).readSheet(file))
  let body
  if (file?.size) body = await file.text()
  else {
    if (new URL(url).protocol !== 'https:') throw Error('https')
    const res = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) throw Error('network')
    body = await res.text()
  }
  if (body.length > 5000000) throw Error('size')
  if (body.trim().startsWith('<')) {
    const doc = new DOMParser().parseFromString(body, 'text/html')
    return [...doc.querySelectorAll('script[type="application/ld+json"]')]
      .flatMap((node) => {
        const obj = JSON.parse(node.textContent)
        return obj['@graph'] || obj
      })
      .filter((r) => ['School', 'Course', 'EducationalOrganization', 'Organization'].includes(r['@type']))
      .map((r) => ({
        name: r.name,
        title: r.name,
        phone: r.telephone,
        website: r.url,
        description: r.description,
      }))
  }
  if (/^[[{]/.test(body.trim())) {
    const json = JSON.parse(body)
    return json.data || json.results || json
  }
  const csv = Papa.parse(body, { header: true, skipEmptyLines: 'greedy', transformHeader: (s) => s.trim() })
  if (csv.errors.length) throw Error('csv')
  return csv.data
}
async function download(table, rows, xlsx) {
  const keys = ['id', ...columns[table].split(' ')]
  const matrix = [keys, ...rows.map((row) => keys.map((k) => safeCell(row[k])))]
  if (xlsx)
    return (await import('write-excel-file/browser'))
      .default(matrix.map((r) => r.map((value) => ({ value, type: String }))))
      .toFile(table + '.xlsx')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF', Papa.unparse(matrix)]))
  a.download = table + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export default function Import() {
  const [target, set] = useState('centers'),
    [batch, preview] = useState(),
    [skip, exclude] = useState(true)
  const { notify } = useAccount(),
    action = useAction()
  const q = useRows(target),
    imports = useRows('imports')
  async function submit(e) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const source_url = data.get('url')
    try {
      const rows = normalize(target, await parse(data.get('file'), source_url), q.data)
      preview({ source_url, source: data.get('source'), rows, target })
    } catch {
      notify(tr('Ошибка чтения. Проверьте формат, размер, доступ и CORS.'))
    }
  }
  async function send() {
    const { rows, ...info } = batch
    const payload = rows.filter((r) => !r.invalid && (!skip || !r.duplicate)).map((r) => r.row)
    if (!payload.length) return notify(tr('Нет подходящих строк'))
    if (await action(() => result(supabase.from('imports').insert({ ...info, payload })))) preview(null)
  }
  return (
    <section className="stack">
      <form className="stack panel" onSubmit={submit}>
        <select
          aria-label={tr('Тип данных')}
          onChange={(e) => {
            set(e.target.value)
            preview(null)
          }}
        >
          {Object.keys(columns).map((k) => (
            <option key={k} value={k}>
              {caption(k)}
            </option>
          ))}
        </select>
        <p>{columns[target]}</p>
        <div className="row">
          {['CSV', 'Excel'].map((v) => (
            <button
              key={v}
              className="action"
              type="button"
              disabled={!q.data}
              onClick={() =>
                download(target, q.data, v === 'Excel').catch(() => notify(tr('Ошибка экспорта')))
              }
            >
              {tr('Экспорт')} {v}
            </button>
          ))}
        </div>
        <label>
          {tr('Источник')}
          <input required name="source" />
        </label>
        <label>
          {tr('URL источника')}
          <input type="url" required name="url" />
        </label>
        <input name="file" type="file" accept=".json,.csv,.xlsx" />
        <label>
          <input required type="checkbox" /> {tr('Разрешение на получение данных проверено')}
        </label>
        <button disabled={!q.data} className="primary">
          {tr('Предпросмотр')}
        </button>
      </form>
      {batch && (
        <>
          <Grid
            rows={batch.rows.map((v, i) => ({
              id: i + 1,
              check: v.invalid ? tr('Ошибка') : v.duplicate ? tr('Возможный дубль') : 'OK',
              ...v.row,
            }))}
          />
          <label>
            <input type="checkbox" checked={skip} onChange={() => exclude(!skip)} />{' '}
            {tr('Пропустить дубликаты')}
          </label>
          <button className="action" onClick={send}>
            {tr('Отправить на модерацию')}
          </button>
        </>
      )}
      <h2>{tr('Пакеты импорта')}</h2>
      <Grid
        rows={imports.data || []}
        actions={(r) =>
          r.status === 'pending' && (
            <div className="stack">
              {[true, false].map((approve) => (
                <button
                  className="action"
                  key={String(approve)}
                  onClick={() =>
                    action(() => result(supabase.rpc('review_import', { batch: r.id, approve })))
                  }
                >
                  {approve ? tr('Создать черновики') : tr('Отклонить')}
                </button>
              ))}
            </div>
          )
        }
      />
    </section>
  )
}
