import { tr } from '../i18n.js'
export default function History({ records, restore, update }) {
  return (
    <details className="mt-3">
      <summary className="w-fit cursor-pointer py-2 font-medium">
        {tr('История поиска (')}
        {records.length})
      </summary>
      <div className="mt-1 grid gap-2 rounded-2xl bg-white p-4">
        {!records.length && <p>{tr('Нажмите «Найти», чтобы сохранить запрос и фильтры в этом браузере.')}</p>}
        {records.map((row) => (
          <div key={row.id} className="flex items-center justify-between gap-2">
            <button className="text-left wrap-anywhere hover:underline" onClick={() => restore(row.filters)}>
              {row.query || tr('Поиск по фильтрам')} · {row.city_id || tr('Все города')} {tr('· Найдено')}{' '}
              {row.results_count}
            </button>
            <button
              className="action"
              aria-label={tr('Удалить ') + row.query}
              onClick={() => update(records.filter((r) => r.id !== row.id))}
            >
              ×
            </button>
          </div>
        ))}
        {!!records.length && (
          <button className="justify-self-start text-sm underline" onClick={() => update([])}>
            {tr('Очистить историю')}
          </button>
        )}
      </div>
    </details>
  )
}
