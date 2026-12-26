import { catalogFields } from './fields.js'
import { tr } from '../i18n.js'
import { createContext, useContext } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import { getCatalog } from '../api/courses'
import { prepareCatalog } from './catalog'
export const Account = createContext(null)
export const useAccount = () => useContext(Account)
export const useCatalog = () =>
  useQuery({ queryKey: ['catalog'], queryFn: getCatalog, select: prepareCatalog })
export async function result(request) {
  const { data, error } = await request
  if (error) throw error
  return data
}
import { message } from './errors.js'
export { message }
export function useRows(table, where = {}, enabled = true) {
  const { user } = useAccount()
  return useQuery({
    queryKey: ['rows', table, user?.id, where],
    enabled: !!supabase && enabled,
    retry: false,
    queryFn: async ({ signal }) => {
      const feedback = table === 'feedback'
      const own =
        feedback && user
          ? new Set(await result(supabase.rpc('my_feedback_ids').abortSignal(signal)))
          : new Set()
      const rows = []
      for (let start = 0; ; start += 500) {
        let q = supabase
          .from(table)
          .select(
            feedback
              ? 'id,center_id,rating,body,pros,cons,status,reply,helpful,created_at'
              : catalogFields[table] || '*',
          )
        if (Object.keys(where).length) q = q.match(where)
        const batch = await result(
          q
            .order('id')
            .range(start, start + 499)
            .abortSignal(signal),
        )
        rows.push(...batch)
        if (batch.length < 500) return feedback ? rows.map((r) => ({ ...r, isMine: own.has(r.id) })) : rows
      }
    },
  })
}
export function useAction() {
  const client = useQueryClient()
  const { notify } = useAccount()
  return async (operation, success = tr('Сохранено')) => {
    try {
      await operation()
      await Promise.all(
        ['rows', 'catalog', 'profile', 'public-centers'].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      )
      if (success) notify(success)
      return true
    } catch (error) {
      notify(message(error))
      return false
    }
  }
}
