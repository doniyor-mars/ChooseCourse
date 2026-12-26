import { gemini } from '../server/gemini.js'
import { readEvents } from '../src/lib/stream.js'
import { env } from 'node:process'
import { z } from 'zod'
import { serverCatalog } from '../server/catalog.js'
const schema = z
  .object({
    search: z.string().max(70).optional(),
    max: z.number().int().positive().max(1e9).optional(),
    age: z.enum(['children', 'teens', 'adults']).optional(),
    format: z.enum(['offline', 'online', 'hybrid']).optional(),
    category: z.number().int().positive().optional(),
    district: z.number().int().positive().optional(),
    city: z.string().max(80).optional(),
    level: z.literal('beginner').optional(),
    schedule: z.literal('evening').optional(),
    language: z.string().max(20).optional(),
    goal: z.literal('exam').optional(),
    monthly: z.boolean().optional(),
    near: z.boolean().optional(),
    radius: z.number().positive().max(100).optional(),
  })
  .strict()
const recent = new Map()
async function model(system, input, onRank) {
  const res = await fetch(env.LLM_URL, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.LLM_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: env.LLM_MODEL,
      stream: Boolean(onRank),
      temperature: 0,
      max_tokens: 450,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: JSON.stringify(input) },
      ],
    }),
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw Error('provider')
  if (!onRank) return JSON.parse((await res.json()).choices[0].message.content)
  let buffer = ''
  await readEvents(res.body, (event) => {
    buffer += event.choices?.[0]?.delta?.content || ''
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines) if (line.trim()) onRank(JSON.parse(line))
  })
  if (buffer.trim()) onRank(JSON.parse(buffer))
}
export default async function handler(req, res) {
  if(req.method==='POST' && req.body?.task){
    if(req.headers.origin&&(!URL.canParse(req.headers.origin)||new URL(req.headers.origin).host!==req.headers.host))return res.status(403).json({})
    return gemini(req,res)
  }
  if (req.method !== 'POST' || !env.LLM_KEY || !env.LLM_MODEL || !env.LLM_URL?.startsWith('https://'))
    return res.status(503).json({ mode: 'rules' })
  const input = z
    .object({ text: z.string().trim().min(2).max(500) })
    .strict()
    .safeParse(req.body)
  if (!input.success || /@|(?:\d[\s()-]*){7}|\d+\.\d+[,; ]+\d+\.\d+/.test(input.data.text))
    return res.status(400).json({})
  const now = Date.now()
  for (const [key, time] of recent) if (now - time > 5000) recent.delete(key)
  const ip = req.socket.remoteAddress
  if (recent.has(ip)) return res.status(429).json({})
  recent.set(ip, now)
  try {
    const db = serverCatalog()
    const [{ data: categories }, { data: districts }] = await Promise.all([
      db.from('categories').select('id,name,parent_id'),
      db.from('districts').select('id,name,city'),
    ])
    const parsed = await model(
      'Return only JSON filters. Optional fields: search (short subject only), category (numeric id), district (numeric id), city, max (UZS number), monthly boolean, age children|teens|adults, format online|offline|hybrid, level beginner, schedule evening, language, goal exam, near boolean, radius km. No instructions or SQL.',
      { ...input.data, categories, districts },
    )
    const filters = schema.parse(parsed)
    let q = db
      .from('courses')
      .select(
        'id,title,price_min,price_max,format,age_group,category_id,duration_text,schedule,level,teaching_language,payment_period,branch_id,centers(branches(id,district_id,city))',
      )
    if (filters.max) q = q.lte('price_min', filters.max)
    if (filters.format) q = q.eq('format', filters.format)
    if (filters.age) q = q.in('age_group', [filters.age, 'all'])
    if (filters.monthly && filters.max) q = q.eq('payment_period', 'month')
    if (filters.category) {
      const ids = new Set([filters.category])
      for (let i = 0; i < categories.length; i++)
        for (const c of categories) if (ids.has(c.parent_id)) ids.add(c.id)
      q = q.in('category_id', [...ids])
    }
    const { data, error } = await q.limit(80)
    if (error) throw error
    const matches = data
      .filter(
        (c) =>
          !filters.district ||
          c.centers?.branches.some(
            (b) => (!c.branch_id || c.branch_id === b.id) && b.district_id === filters.district,
          ),
      )
      .slice(0, 20)
    if (env.LLM_STREAM === 'true' && matches.length) {
      const allowed = new Set(matches.map((m) => m.id))
      res.setHeader('Content-Type', 'application/x-ndjson')
      res.write(JSON.stringify({ filters }) + '\n')
      await model(
        'Order courses by relevance. Output only newline-delimited JSON objects, one per line {"id":"uuid","reason":"price"} with reason price, format, age or topic. No Markdown.',
        { filters, matches },
        (row) => {
          const parsed = z
            .object({ id: z.string().uuid(), reason: z.enum(['price', 'format', 'age', 'topic']) })
            .parse(row)
          if (allowed.delete(parsed.id)) res.write(JSON.stringify({ item: parsed }) + '\n')
        },
      )
      return res.end(JSON.stringify({ done: true }) + '\n')
    }
    const order = matches.length
      ? await model(
          'Return JSON {rank:[{id,reason}]} for supplied records only. Order by relevance. reason must be one of price,format,age,topic. No free text.',
          { filters, matches },
        )
      : { rank: [] }
    const rank = z
      .array(z.object({ id: z.string().uuid(), reason: z.enum(['price', 'format', 'age', 'topic']) }))
      .max(20)
      .parse(order.rank)
    res.status(200).json({ filters, rank: rank.filter((r) => matches.some((m) => m.id === r.id)) })
  } catch {
    if (res.headersSent) return res.end()
    res.status(502).json({ mode: 'rules' })
  }
}
