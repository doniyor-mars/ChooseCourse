import { tr } from '../i18n.js'
import { useState, useEffect, useRef } from 'react'
import { useAccount, result, message } from '../lib/account'
import { LibraryContext, local, keys, merge } from '../lib/library'
import { save } from '../lib/storage'
import { supabase } from '../lib/supabase'

function Shelf({ children }) {
  const { user, profile, notify } = useAccount()
  const [values, set] = useState(() => (user ? null : merge(local())))
  const [failed, fail] = useState(false)
  const pending = useRef(Promise.resolve())
  const uid = user?.id
  const hidden = profile?.private_history
  useEffect(() => {
    if (!uid || hidden === undefined) return
    let live = true
    async function init() {
      const data = await result(supabase.from('user_library').select('*').eq('id', uid).maybeSingle())
      if (!live) return
      const guest = local()
      const next = merge(data || {}, guest)
      if (hidden) next.history = []
      if (!data || Object.values(guest).some((x) => x?.length) || (hidden && data.history.length))
        await result(supabase.from('user_library').upsert({ id: uid, ...next }))
      if (!live) return
      for (const name of Object.values(keys)) save(name, [])
      set(next)
    }
    init().catch((e) => {
      if (live) {
        notify(message(e))
        fail(true)
      }
    })
    return () => {
      live = false
    }
  }, [uid, hidden, notify])
  const current = values || merge()
  function change(field, next) {
    if (!values || user === undefined) return notify(tr('Дождитесь загрузки аккаунта.'))
    if (field === 'history' && hidden) return
    if (next.length > 500) return notify(tr('Достигнут лимит.'))
    const updated = { ...current, [field]: next }
    set(updated)
    if (!uid) {
      if (!save(keys[field], next)) notify(tr('Не удалось сохранить в браузере.'))
      return
    }
    pending.current = pending.current
      .then(() =>
        result(
          supabase
            .from('user_library')
            .update({ [field]: next })
            .eq('id', uid)
            .select('id')
            .single(),
        ),
      )
      .catch((e) => {
        notify(message(e))
        fail(true)
      })
  }
  return (
    <LibraryContext.Provider value={{ ...current, change, ready: !!values }}>
      {failed && <p role="alert">{tr('Синхронизация недоступна. Обновите страницу.')}</p>}
      {children}
    </LibraryContext.Provider>
  )
}
export default function Library({ children }) {
  const { user } = useAccount()
  return <Shelf key={user?.id || 'guest'}>{children}</Shelf>
}
