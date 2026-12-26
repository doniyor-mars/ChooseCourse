import {directoryRows,attachDirectory} from '../lib/directory.js'
import { catalogFields } from '../lib/fields.js'
import { tr } from '../i18n.js'
import { catalogClient as supabase } from '../lib/supabase'
import { message } from '../lib/errors.js'
import { localized } from '../i18n.js'
export async function logSearch(query, count) {
  if (!supabase) return false
  const { error } = await supabase
    .from('search_log')
    .insert({ query, results_count: count })
    .abortSignal(AbortSignal.timeout(10000))
  if (error) console.warn('Search log unavailable', error.code)
  return !error
}

export const centerFields = catalogFields.centers + ',branches(' + catalogFields.branches + ')'
const fields = catalogFields.courses + ',centers(' + centerFields + ')'

// Читаем страницы до конца, даже если сервер ограничивает размер ответа.
export async function readAll(supabase, table, columns, signal) {
  if (!supabase) throw new Error(tr('Проверьте настройки Supabase в .env и перезапустите Vite.'))
  const rows = []
  let total
  while (true) {
    const { data, error, count } = await supabase
      .from(table)
      .select(columns, rows.length ? {} : { count: 'exact' })
      .order('id')
      .range(rows.length, rows.length + 499)
      .abortSignal(AbortSignal.any([signal, AbortSignal.timeout(15000)]))
      .retry(false) // За повтор отвечает React Query.

    if (error) {
      if (signal.aborted) throw signal.reason
      console.error('Catalog request failed', table, error.code)
      throw new Error(tr('Не удалось загрузить каталог. Проверьте соединение и попробуйте снова.'), {
        cause: error,
      })
    }
    if (!Array.isArray(data) || (!data.length && (total ?? count) > rows.length)) throw new Error(tr('Ошибка загрузки'))
    total ??= count
    rows.push(...data)
    if (!data.length || (total != null && rows.length >= total)) return rows
    if (total == null && data.length < 500) return rows
  }
}

export async function getCatalog({ signal }) {
  if (!supabase) throw new Error(tr('Проверьте настройки Supabase в .env и перезапустите Vite.'))
  const [courses, categories, districts, sources,summary,sites,areas] = await Promise.all([
    readAll(supabase, 'courses', fields, signal),
    readAll(supabase, 'categories', catalogFields.categories, signal),
    readAll(supabase, 'districts', 'id, name, city', signal),
    directoryRows(supabase,'directory_sources','id',signal),
    directoryRows(supabase,'catalog_summary','course_id',signal),
    directoryRows(supabase,'course_locations','id',signal),
    directoryRows(supabase,'training_areas','center_id',signal),
  ])
  if(signal.aborted) throw signal.reason
  attachDirectory(courses,sources,summary,areas,sites)
  if(summary.error) console.warn('Catalog summary unavailable',summary.error.code)
  return {
    summaryError: summary.error ? message(summary.error) : null,
    courses: courses.map((c) => ({ ...localized(c), originalTitle:c.title, originalDescription:c.description, originalProgram:c.program,centers: c.centers && {...localized(c.centers),originalName:c.centers.name} })),
    categories: categories.map(c=>({...localized(c),originalName:c.name})),
    districts,
  }
}
