import { digest, memory, Failure } from './guard.js'
import { prepareCatalog, regions } from '../src/lib/catalog.js'
import { recommend } from '../src/lib/assistant.js'
import { matchScore } from '../src/lib/match.js'
import { env } from 'node:process'
import { Buffer } from 'node:buffer'
import { createClient } from '@supabase/supabase-js'

// Serverless functions only need public catalog access, even when running on Vercel.
export function serverCatalog(jwt, signal) {
  const key = env.CATALOG_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY
  const url = env.CATALOG_URL || env.VITE_SUPABASE_URL
  if (!key || !url?.startsWith('https://')) throw Error('catalog config')
  if (!key.startsWith('sb_publishable_')) {
    const role = JSON.parse(Buffer.from(key.split('.')[1] || '', 'base64url').toString()).role
    if (role !== 'anon') throw Error('public key required')
  }
  return createClient(url, key, {
    global: {
      headers: jwt ? { Authorization: 'Bearer ' + jwt } : {},
      fetch: (url, opts) =>
        fetch(url, {
          ...opts,
          redirect: 'error',
          signal: signal && opts.signal ? AbortSignal.any([signal, opts.signal]) : signal || opts.signal,
        }),
    },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
const dictionaries = memory(3, 300000),
  results = memory(32, 60000)
async function rows(request) {
  const { data, error } = await request.retry(false)
  if (error || !Array.isArray(data)) throw new Failure('SUPABASE_ERROR')
  return data
}
export async function references(db, revision) {
  const cached = dictionaries.get(revision)
  if (cached) return cached
  async function all(table, columns) {
    const list = []
    for (;;) {
      const page = await rows(
        db
          .from(table)
          .select(columns)
          .order('id')
          .range(list.length, list.length + 499),
      )
      list.push(...page)
      if (page.length < 500) return list
    }
  }
  const [categories, districts] = await Promise.all([
    all('categories', 'id,parent_id,name,slug,translations'),
    all('districts', 'id,name,city'),
  ])
  const ref = { categories, ...prepareCatalog({ categories, districts, courses: [] }) }
  dictionaries.set(revision, ref)
  return ref
}
export async function candidates(db, ref, params, ids, guard) {
  const key = digest([guard.revision, guard.scope, params, ids])
  const cached = results.get(key)
  if (cached) return cached
  const f = {}
  if (ids) f.keys = ids
  else {
    for (const field of ['format', 'age', 'max', 'district']) if (params[field]) f[field] = params[field]
    if (params.max && params.monthly) f.monthly = true
    if (params.category)
      f.categories = [...ref.tree]
        .filter(([, path]) => path.some((c) => String(c.id) === params.category))
        .map(([id]) => String(id))
    if (params.city) {
      f.city = params.city
      f.cities = [
        params.city,
        ...regions.flatMap((r) =>
          Object.entries(r.settlements || {})
            .filter(([, d]) => d === params.city)
            .map(([name]) => name),
        ),
      ]
    }
  }
  let items = []
  for (;;) {
    const page = await rows(db.rpc('ai_candidates', { f }).order('id'))
    const data = prepareCatalog({ ...ref, courses: page.map((row) => row.item) })
    if (ids) items.push(...data.items)
    else {
      const matches = recommend(data, { ...params, unlimited: true }, null)
      for (const c of matches) {
        c.key = c.id
        c.match = matchScore(c, params)
      }
      items = items
        .concat(matches)
        .sort(
          (a, b) =>
            (b.match.score ?? -1) - (a.match.score ?? -1) ||
            b.score - a.score ||
            (b.summary?.center_rating ?? b.best?.rating ?? -1) -
              (a.summary?.center_rating ?? a.best?.rating ?? -1),
        )
        .slice(0, 8)
    }
    if (page.length < 80) break
    if (f.after === page.at(-1).id) throw new Failure('SUPABASE_ERROR')
    f.after = page.at(-1).id
  }
  if (items.length <= 8) results.set(key, items)
  return items
}
