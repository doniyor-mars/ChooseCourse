import { createHmac, randomBytes } from 'node:crypto'
import { env } from 'node:process'
import { isIP } from 'node:net'
import { Buffer } from 'node:buffer'

export class Failure extends Error {
  constructor(code, retry) {
    super(code)
    this.retry = retry
  }
}
const secret = randomBytes(32)
export const digest = (value) => createHmac('sha256', secret).update(JSON.stringify(value)).digest('hex')
export function memory(limit, ttl) {
  const entries = new Map()
  function remove(key) {
    clearTimeout(entries.get(key)?.timer)
    entries.delete(key)
  }
  return {
    get(key) {
      const hit = entries.get(key)
      if (hit?.until > Date.now()) return structuredClone(hit.value)
      remove(key)
    },
    set(key, value) {
      remove(key)
      if (entries.size >= limit) remove(entries.keys().next().value)
      const timer = setTimeout(() => remove(key), ttl)
      timer.unref()
      entries.set(key, { timer, until: Date.now() + ttl, value: structuredClone(value) })
    },
  }
}
function integer(name, fallback, min = 1, max = 1000000000) {
  const n = Number(env[name] ?? fallback)
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new Failure('SUPABASE_ERROR')
  return n
}
export function retrySeconds(value, now = Date.now()) {
  if (!value) return 0
  const seconds = /^\d+$/.test(value) ? Number(value) : (Date.parse(value) - now) / 1000
  return Math.max(0, Math.min(2147483647, Math.ceil(seconds) || 0))
}
export async function admission(req, signal, serverCatalog) {
  const scoped = !env.SUPABASE_SECRET_KEY && /^[a-f0-9]{64}$/.test(env.AI_GUARD_TOKEN || '')
  const key = scoped ? env.AI_GUARD_TOKEN : env.SUPABASE_SECRET_KEY
  const url = env.CATALOG_URL || env.VITE_SUPABASE_URL
  if ((!scoped && !key?.startsWith('sb_secret_')) || !url?.startsWith('https://')) throw new Failure('SUPABASE_ERROR')
  const headers = scoped
    ? { apikey: env.CATALOG_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY, 'x-cc-guard': key }
    : { apikey: key }
  const rpc = async (p, independent = false) => {
    try {
      const r = await fetch(new URL(scoped ? '/rest/v1/rpc/ai_admission' : '/rest/v1/rpc/ai_guard', url), {
        method: 'POST',
        redirect: 'error',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p }),
        signal: AbortSignal.any([AbortSignal.timeout(3500), ...(independent ? [] : [signal])]),
      })
      if (!r.ok) {
        await r.body?.cancel()
        throw Error()
      }
      const result = await r.json()
      if (result.denied)
        throw new Failure(
          result.denied === 'rate' ? 'RATE_LIMIT_EXCEEDED' : 'GEMINI_QUOTA_ERROR',
          result.retry,
        )
      return result
    } catch (e) {
      if (e instanceof Failure) throw e
      throw new Failure('SUPABASE_ERROR')
    }
  }
  const raw = env.VERCEL === '1' ? req.headers['x-real-ip'] : req.socket?.remoteAddress
  const ip = typeof raw === 'string' && isIP(raw) ? raw.replace(/^::ffff:(?=\d+\.)/i, '') : 'unknown'
  const hash = (value) => createHmac('sha256', key).update(value).digest('hex')
  const jwt = req.headers.authorization?.match(/^Bearer ([\w.-]{10,8192})$/i)?.[1]
  let account = null,
    user = null
  if (req.headers.authorization) {
    if (!jwt) throw new Failure('AUTH')
    const { data, error } = await serverCatalog(undefined, signal).auth.getUser(jwt)
    if (error || !data?.user?.id) throw new Failure('AUTH')
    user = data.user.id
    account = hash('user:' + user)
  }
  const { revision } = await rpc({
    op: 'entry',
    ip: hash('ip:' + ip),
    account,
    ipLimit: integer('AI_IP_RPM', 15),
    userLimit: integer('AI_USER_RPM', 10),
  })
  if (!Number.isSafeInteger(revision)) throw new Failure('SUPABASE_ERROR')
  return {
    revision,
    scope: account || randomBytes(16).toString('hex'),
    user,
    async reserve(stage, body, output) {
      const ratio = (100 - integer('AI_RESERVE_PERCENT', 10, 0, 99)) / 100
      const budget = (name, n) => Math.floor(integer(name, n) * ratio)
      // Conservative preflight estimate, including schema and instruction overhead.
      const { ticket } = await rpc({
        op: 'reserve',
        stage,
        input: Buffer.byteLength(body) + 256,
        output,
        rpm: budget('AI_RPM', 10),
        tpm: budget('AI_TPM', 60000),
        rpd: budget('AI_RPD', 200),
      })
      if (!Number.isSafeInteger(ticket)) throw new Failure('SUPABASE_ERROR')
      return ticket
    },
    async settle(ticket, usage) {
      const input = usage?.promptTokenCount,
        total = usage?.totalTokenCount
      if (
        Number.isSafeInteger(input) &&
        Number.isSafeInteger(total) &&
        total >= input &&
        input >= 0 &&
        total > 0
      )
        await rpc({ op: 'settle', ticket, input, output: total - input }, true)
    },
    async cooldown(header) {
      const { retry } = await rpc({ op: 'cooldown', retry: retrySeconds(header) }, true)
      throw new Failure('GEMINI_QUOTA_ERROR', retry)
    },
  }
}
