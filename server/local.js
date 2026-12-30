import { env, cwd } from 'node:process'
import { loadEnv } from 'vite'
import assistant from '../api/assistant.js'
import { createOtpHandler } from './otp.js'
import sitemap from '../api/sitemap.js'
function install(server) {
  const vars = loadEnv(server.config.mode, cwd(), ['OTP_SHARED_LIMITS','SMTP_', 'SUPABASE_SERVICE_ROLE_KEY','SUPABASE_SECRET_KEY','AI_','GEMINI_API_KEY','VITE_SUPABASE_', 'LLM_', 'CATALOG_', 'SITE_URL'])
  // Avoid pinning an empty OTP credential in process.env across Vite restarts.
  const otp = createOtpHandler(vars)
  for (const [k, v] of Object.entries(vars)) {
    if (!k.startsWith('SMTP_') && k!=='SUPABASE_SERVICE_ROLE_KEY') env[k] ??= v
  }
  server.middlewares.use(async (req, res, next) => {
    const url = new URL(req.url, 'http://localhost')
    const fn = { '/api/otp': otp, '/api/assistant': assistant, '/sitemap.xml': sitemap, '/robots.txt': sitemap }[url.pathname]
    if (!fn) return next()
    res.status = (n) => {
      res.statusCode = n
      return res
    }
    res.json = (data) => {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(data))
    }
    try {
      if (fn === assistant || fn === otp) {
        const allowed = new Set([req.headers.host])
        if (env.SITE_URL && URL.canParse(env.SITE_URL)) allowed.add(new URL(env.SITE_URL).host)
        if (req.headers.origin) {
          if (!URL.canParse(req.headers.origin) || !allowed.has(new URL(req.headers.origin).host))
            return res.status(403).end()
        }
        let raw = ''
        req.setEncoding('utf8')
        for await (const part of req) {
          raw += part
          if (raw.length > 4096) return res.status(413).end()
        }
        req.body = JSON.parse(raw || '{}')
      }
      await fn(req, res)
    } catch (error) {
      console.error('Local API request failed', url.pathname, error?.name)
      if (!res.headersSent) res.statusCode = 400
      res.end()
    }
  })
}
export const localApi = {
  name: 'choosecourse-api',
  configureServer: install,
  configurePreviewServer: install,
}
