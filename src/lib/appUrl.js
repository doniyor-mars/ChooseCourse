// Environment-aware public origin used for Supabase Auth links.
// Development must be reachable from phones and other devices on the same Wi-Fi,
// so it uses the current LAN IP instead of localhost. Production NEVER uses a private IP.

export const PRIVATE_HOST =
  /^(localhost|127\.\d+\.\d+\.\d+|::1|0\.0\.0\.0|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[?fe80:)/i


export function isPrivateOrigin(value) {
  try {
    const host = new URL(value).hostname.replace(/\.$/, '')
    return PRIVATE_HOST.test(host) || /(?:^|\.)(?:localhost|local)$/i.test(host) ||
      /^\[(?:::1?$|::1?\]|::ffff:|f[cd][0-9a-f]{2}:|fe[89ab][0-9a-f]:)/i.test(host)
  } catch {
    return true
  }
}

export function isLocalhostOrigin(value) {
  try {
    const host = new URL(value).hostname
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]'
  } catch {
    return false
  }
}

function fromEnv(raw) {
  try {
    const url = new URL(raw)
    if (!['http:', 'https:'].includes(url.protocol)) return ''
    return url.origin
  } catch {
    return ''
  }
}

export function resolveAuthOrigin({ dev, appUrl = '', siteUrl = '', origin = '' }) {
  if (dev) {
    // Keep the actual LAN host and port when DHCP changes the dev address.
    if (fromEnv(origin) && isPrivateOrigin(origin) && !isLocalhostOrigin(origin)) return fromEnv(origin)
    const configured = fromEnv(appUrl)
    if (configured && !isLocalhostOrigin(configured)) return configured
    return isLocalhostOrigin(origin) ? '' : fromEnv(origin)
  }
  const explicit = fromEnv(siteUrl)
  if (explicit && explicit.startsWith('https:') && !isPrivateOrigin(explicit)) return explicit
  const current = fromEnv(origin)
  if (current && current.startsWith('https:') && !isPrivateOrigin(current)) return current
  // No public HTTPS origin: do NOT fall back to localhost or a private IP.
  // Supabase Dashboard Site URL remains authoritative in that misconfiguration case.
  return ''
}


const currentOrigin = typeof window !== 'undefined' ? window.location.origin : ''

export const authOrigin = resolveAuthOrigin({
  dev: Boolean(import.meta.env?.DEV),
  appUrl: import.meta.env?.DEV ? import.meta.env.VITE_APP_URL || '' : '',
  siteUrl: import.meta.env?.VITE_SITE_URL || '',
  origin: currentOrigin,
})

export const authRedirect = (path) =>
  authOrigin ? new URL(path, authOrigin).href : undefined
