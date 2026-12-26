import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

function connect(guest = false) {
  if (!url || !key) return null
  try {
    if (key.startsWith('sb_secret_')) return null
    if (key.startsWith('eyJ')) {
      const payload = key.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')
      if (JSON.parse(atob(payload)).role !== 'anon') return null
    }
    return createClient(url, key, {
      auth: {
        persistSession: !guest,
        autoRefreshToken: !guest,
        flowType: 'pkce',
        detectSessionInUrl: !guest && !new URLSearchParams(window.location.search).has('code'),
        ...(guest ? { storageKey: 'cc-public' } : {}),
      },
    })
  } catch (error) {
    console.error('Supabase configuration error', error.name)
    return null
  }
}

export const supabase = connect()
export const catalogClient = connect(true)
export async function assistantHeaders(){
 const token=(await supabase?.auth.getSession())?.data?.session?.access_token
 return {'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}
}
