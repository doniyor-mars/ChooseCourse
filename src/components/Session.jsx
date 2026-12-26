import { tr } from '../i18n.js'
import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigate, useLocation } from 'react-router-dom'
import { Account, useAccount, result } from '../lib/account'
import { supabase } from '../lib/supabase'

export default function Session({ children }) {
  const [user, setUser] = useState(supabase ? undefined : null)
  const [notice, notify] = useState('')
  const client = useQueryClient()
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        client.clear()
        notify(tr('Сессия завершена. Войдите снова, чтобы открыть кабинет.'))
      }
      setUser(session?.user || null)
    })
    return () => data.subscription.unsubscribe()
  }, [client])
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => notify(''), 5000)
      return () => clearTimeout(timer)
    }
  }, [notice])
  const profile = useQuery({
    queryKey: ['profile', user?.id],
    enabled: !!user,
    retry: false,
    refetchOnWindowFocus: 'always',
    queryFn: () => result(supabase.from('profiles').select('*').eq('id', user.id).single()),
  })
  return (
    <Account.Provider
      value={{
        user,
        profile: profile.data,
        role: profile.data?.role,
        loading: user === undefined || (!!user && profile.isLoading),
        notify,
      }}
    >
      {profile.isError && (
        <p role="alert">
          {tr('Ошибка загрузки')}{' '}
          <button className="action" onClick={() => profile.refetch()}>
            {tr('Попробовать снова')}
          </button>
        </p>
      )}
      {children}
      {notice && (
        <button role="status" className="toast" onClick={() => notify('')}>
          {notice}
        </button>
      )}
    </Account.Provider>
  )
}
export function Private({ roles, children }) {
  const { user, role, loading } = useAccount()
  const location = useLocation()
  if (loading) return <p>{tr('Загрузка…')}</p>
  if (!user)
    return <Navigate replace to={'/auth?next=' + encodeURIComponent(location.pathname + location.search)} />
  if (roles && !roles.includes(role)) return <p role="alert">{tr('Нет доступа к разделу')}</p>
  return children
}
