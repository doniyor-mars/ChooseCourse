// Read-only diagnostics for ChooseCourse Auth redirect configuration.
// Does not send emails, create users, or mutate Supabase.
import { networkInterfaces } from 'node:os'
import { readFileSync } from 'node:fs'
import { env, loadEnvFile } from 'node:process'

loadEnvFile()
loadEnvFile('.env.local')

const ipv4 = Object.values(networkInterfaces())
  .flat()
  .filter((n) => n?.family === 'IPv4' && !n.internal)
  .map((n) => n.address)
const primary = ipv4[0] || 'unknown'
const configured = env.VITE_APP_URL || ''
const configuredHost = (() => {
  try { return new URL(configured).hostname } catch { return '' }
})()

const checks = [
  ['Текущий LAN IP', primary],
  ['VITE_APP_URL (dev)', configured],
  ['IP совпадает с текущим', configuredHost === primary ? 'OK' : `НЕ СОВПАДАЕТ (нужен http://${primary}:5173)`],
  ['Production VITE_SITE_URL', env.VITE_SITE_URL || 'не задан (нужен настоящий HTTPS-домен в продакшене)'],
]

for (const [label, value] of checks) console.log(`${label}: ${value}`)

if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) {
  try {
    const res = await fetch(env.VITE_SUPABASE_URL + '/auth/v1/settings', {
      headers: { apikey: env.VITE_SUPABASE_ANON_KEY },
      signal: AbortSignal.timeout(8000),
    })
    const data = await res.json()
    console.log('Supabase email auth:', data.external?.email)
    console.log('Supabase Google OAuth:', data.external?.google)
    console.log('Supabase signup enabled:', !data.disable_signup)
    console.log('Supabase email autoconfirm:', data.mailer_autoconfirm)
    console.log('Site URL (не публикуется в /settings): проверьте в Supabase Dashboard вручную')
  } catch (error) {
    console.log('Supabase settings недоступны:', error.message)
  }
}
