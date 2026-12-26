import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { networkInterfaces } from 'node:os'
import { cwd } from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import { localApi } from './server/local.js'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, cwd(), ['VITE_'])
  let appHostname = ''
  try {
    appHostname = new URL(env.VITE_APP_URL || '').hostname
  } catch {
    // Invalid VITE_APP_URL falls back to localhost-only allowlist.
  }
  // A stale private address in .env should not send email links to a different machine.
  const addresses = Object.values(networkInterfaces()).flat().filter(a =>
    a?.family === 'IPv4' && !a.internal && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))
  const lan = addresses.filter(a => a.address.split('.').slice(0,3).join('.') === appHostname.split('.').slice(0,3).join('.'))
  const useLan = mode === 'development' && lan.length === 1 && lan[0].address !== appHostname
  const allowedHosts = [...new Set(['localhost', '127.0.0.1', appHostname].filter(Boolean))]
  return {
    define: useLan ? {'import.meta.env.VITE_APP_URL': JSON.stringify(new URL(env.VITE_APP_URL).origin.replace(appHostname,lan[0].address))} : {},
    server: {
      host: '0.0.0.0',
      port: 5173,
      allowedHosts,
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.production-backup/**'] },
    },
    preview: { host: '0.0.0.0' },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'supabase', test: /node_modules[\\/]@supabase/ },
              { name: 'locales', test: /translations\.js|node_modules[\\/]i18next/ },
            ],
          },
        },
      },
    },
    plugins: [react(), tailwindcss(), localApi],
  }
})
