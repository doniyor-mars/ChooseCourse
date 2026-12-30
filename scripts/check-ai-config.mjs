import { loadEnv } from 'vite'
import process, { env, argv, exitCode } from 'node:process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { Buffer } from 'node:buffer'

const secrets = ['SMTP_PASS', 'SMTP_USER', 'AI_GUARD_TOKEN', 'GEMINI_API_KEY', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'LLM_KEY']
const values = new Set()
let failed = !!exitCode
for (const mode of ['development', 'production']) {
  const config = loadEnv(mode, '.', '')
  for (const name of secrets) if (config[name]?.trim()) values.add(config[name].trim())
  const url = config.CATALOG_URL || config.VITE_SUPABASE_URL
  const key = config.CATALOG_PUBLISHABLE_KEY || config.VITE_SUPABASE_ANON_KEY
  const publicKey = (k) => {
    if (k?.startsWith('sb_publishable_')) return true
    try {
      return JSON.parse(Buffer.from(k.split('.')[1], 'base64url')).role === 'anon'
    } catch {
      return false
    }
  }
  const checks = {
    gemini: Boolean(config.GEMINI_API_KEY?.trim()),
    guard: config.SUPABASE_SECRET_KEY?.startsWith('sb_secret_') || /^[a-f0-9]{64}$/.test(config.AI_GUARD_TOKEN || ''),
    urlMatches: Boolean(url?.startsWith('https://') && url === config.VITE_SUPABASE_URL),
    publicKeys: publicKey(key) && publicKey(config.VITE_SUPABASE_ANON_KEY),
    aiEnabled: config.VITE_AI_ENABLED !== 'false',
  }
  console.log(mode, checks)
  if (
    Object.entries(config).some(
      ([k, v]) =>
        k.startsWith('VITE_') && ([...values].some((s) => v.includes(s)) || v.startsWith('sb_secret_')),
    )
  )
    failed = true
  if (argv.includes('--strict') && mode === 'production' && !Object.values(checks).every(Boolean))
    failed = true
}
let count = 0,
  hits = 0
for (const path of readdirSync('dist', { recursive: true })) {
  const file = 'dist/' + path
  if (!statSync(file).isFile()) continue
  count++
  const bytes = readFileSync(file)
  if (
    [...values].some((s) => bytes.includes(s)) ||
    /AIza[\w-]{35}|sb_secret_[\w-]{12,}|GEMINI_API_KEY|SUPABASE_SECRET_KEY/.test(bytes.toString())
  )
    hits++
}
console.log({ files: count, suspectFiles: hits, hostingEnvironment: !!env.VERCEL })
if (!count || hits || failed) process.exitCode = 1
