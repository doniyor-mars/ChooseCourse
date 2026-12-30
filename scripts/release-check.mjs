import { loadEnv } from 'vite'
import process from 'node:process'
import { readFileSync, readdirSync } from 'node:fs'
import { isPrivateOrigin } from '../src/lib/appUrl.js'
const cfg = loadEnv('production', '.', '')
const origin = (value) => {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'https:' &&
      url.origin === value &&
      !isPrivateOrigin(value) &&
      !url.hostname.endsWith('.local')
    )
  } catch {
    return false
  }
}
const checks = {
  publicDomain: origin(cfg.VITE_SITE_URL) && cfg.SITE_URL === cfg.VITE_SITE_URL,
  catalog:
    origin(cfg.VITE_SUPABASE_URL) &&
    (!cfg.CATALOG_URL || cfg.CATALOG_URL === cfg.VITE_SUPABASE_URL) &&
    !!(cfg.CATALOG_PUBLISHABLE_KEY || cfg.VITE_SUPABASE_ANON_KEY),
  email:
    cfg.SMTP_HOST === 'smtp.gmail.com' &&
    cfg.SMTP_PORT === '465' &&
    cfg.SMTP_SECURE === 'true' &&
    !!cfg.SMTP_USER &&
    !!cfg.SMTP_PASS &&
    !!cfg.SUPABASE_SERVICE_ROLE_KEY,
  noLegacyProvider: !cfg.LLM_KEY,
  maps: !!cfg.VITE_GEOAPIFY_KEY,
  noLocalOrigin: true,
}
for (const file of readdirSync('dist/assets').filter((n) => n.endsWith('.js'))) {
  // React Router uses a URL parsing base. Supabase Auth supplies an unused library default.
  const code = readFileSync('dist/assets/' + file, 'utf8')
    .replaceAll('http://localhost:9999`,storageKey:`supabase.auth.token', '')
    .replace(/http:\/\/localhost`;\w+&&\(\w+=\w+\.location\.origin/g, '')
    .replace(/http:\/\/localhost`\);function \w+\(\w+\)\{if\(\w+\.createURL/g, '')
  if (/https?:\/\/(?:localhost|127\.0\.0\.1|192\.168\.|0\.0\.0\.0)/.test(code)) {
    checks.noLocalOrigin = false
    console.error('Inspect local origin in', file)
  }
}
console.log(checks)
if (Object.values(checks).includes(false)) process.exitCode = 1
