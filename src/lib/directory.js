// PostgREST range limits apply to set-returning functions too.
export async function directoryRows(client, name, key, signal) {
  const rows = []
  for (;;) {
    const { data, error } = await client
      .rpc(name, {}, { get: true })
      .order(key)
      .range(rows.length, rows.length + 499)
      .abortSignal(AbortSignal.any([signal, AbortSignal.timeout(15000)]))
      .retry(false)
    if (error || !Array.isArray(data)) return { data: [], error: error || Error('Unexpected response') }
    if (rows.length && data.length && data[0][key] === rows[0][key]) throw Error('Repeated directory page')
    rows.push(...data)
    if (data.length < 500) return { data: rows }
  }
}
export function attachDirectory(courses, sources, summary, areas, sites) {
  const byId = new Map(sites.data.map((r) => [r.id, r.locations]))
  const lookup = new Map(sources.data.map((r) => [r.id, r]))
  const byCourse = new Map(summary.data.map((r) => [r.course_id, r]))
  const byCenter = new Map(areas.data.map((r) => [r.center_id, r]))
  for (const c of courses) {
    c.sites = byId.get(c.id)
    c.program_source = lookup.get(c.id)?.url
    c.summary = byCourse.get(c.id)
    if (!c.centers) continue
    const center = lookup.get(c.center_id)
    c.centers.official_source = center?.url
    c.centers.verified_on = center?.checked
    c.centers.founded_year = center?.founded
    c.centers.area = byCenter.get(c.center_id)
    for (const b of c.centers.branches || []) b.source_url = lookup.get(b.id)?.url
  }
}
export const provenRating = (b) =>
  b?.rating_source?.trim() &&
  b.rating_checked_at &&
  b.rating_count > 0 &&
  Number.isFinite(b.rating) &&
  b.rating >= 0 &&
  b.rating <= 5
    ? b.rating
    : null
