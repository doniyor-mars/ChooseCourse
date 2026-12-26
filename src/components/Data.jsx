import { locale } from '../i18n'
import { caption, translatedNotice } from '../lib/captions'
import { tr } from '../i18n.js'
import { useState } from 'react'
import { useAction, useRows, useAccount, result, message } from '../lib/account'
import { supabase } from '../lib/supabase'
function tableValue(k, v) {
  if (v == null) return '—'
  if (k === 'body') return translatedNotice(v)
  if (k.endsWith('_at')) return new Date(v).toLocaleString(locale)
  return String(
    [
      'role',
      'status',
      'publication',
      'verification',
      'price_status',
      'kind',
      'format',
      'age_group',
      'payment_period',
    ].includes(k)
      ? caption(v)
      : v,
  )
}
export function Grid({ rows, actions, fields, children }) {
  const [text, search] = useState(''),
    [page, set] = useState(0)
  const filtered = rows.filter((r) => JSON.stringify(r).toLowerCase().includes(text.trim().toLowerCase()))
  const keys = fields || Object.keys(rows[0] || {})
  const offset = Math.min(page, Math.max(0, Math.ceil(filtered.length / 15) - 1))
  return (
    <div className="stack">
      <div className="row">
        <input
          type="search"
          placeholder={tr('Поиск')}
          aria-label={tr('Поиск')}
          value={text}
          onChange={(e) => {
            search(e.target.value)
            set(0)
          }}
        />
        {children}
      </div>
      <div className="scroll">
        {!filtered.length ? (
          tr('Нет данных')
        ) : (
          <table>
            <thead>
              <tr>
                {actions && <th>{tr('Действия')}</th>}
                {keys.map((k) => (
                  <th key={k}>{caption(k)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(offset * 15, offset * 15 + 15).map((r) => (
                <tr key={r.id}>
                  {actions && <td>{actions(r)}</td>}
                  {keys.map((k) => (
                    <td key={k}>
                      {typeof r[k] === 'object' && r[k] !== null ? JSON.stringify(r[k]) : tableValue(k, r[k])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="row">
        <button className="action" disabled={!offset} onClick={() => set(offset - 1)}>
          {tr('Назад')}
        </button>
        {offset + 1} / {Math.max(1, Math.ceil(filtered.length / 15))}
        <button
          className="action"
          disabled={(offset + 1) * 15 >= filtered.length}
          onClick={() => set(offset + 1)}
        >
          {tr('Далее')}
        </button>
      </div>
    </div>
  )
}
export default function Data({ table, where }) {
  const { user } = useAccount()
  const q = useRows(table, where),
    act = useAction()
  const call = (f) => act(() => result(f))
  if (q.error) return <p>{message(q.error)}</p>
  if (!q.data) return <p>{tr('Загрузка…')}</p>
  const actions = {
    profiles: (r) =>
      r.id !== user.id && (
        <select
          aria-label={tr('Роль')}
          value={r.role}
          onChange={(e) => {
            if (confirm(tr('Изменить роль?')))
              call(supabase.rpc('assign_role', { person: r.id, new_role: e.target.value }))
          }}
        >
          {['student', 'owner', 'moderator', 'admin'].map((role) => (
            <option key={role} value={role}>
              {caption(role)}
            </option>
          ))}
        </select>
      ),
    notifications: (r) =>
      r.user_id === user.id &&
      !r.seen && (
        <button onClick={() => call(supabase.from(table).update({ seen: true }).eq('id', r.id))}>
          {tr('Прочитано')}
        </button>
      ),
    reports: (r) =>
      r.status === 'pending' && (
        <button onClick={() => call(supabase.from(table).update({ status: 'closed' }).eq('id', r.id))}>
          {tr('Закрыть')}
        </button>
      ),
    settings: (r) => (
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          call(
            supabase
              .from(table)
              .update(Object.fromEntries(new FormData(e.target)))
              .eq('id', r.id),
          )
        }}
      >
        {['fresh_days', 'stale_days'].map((k) => (
          <label key={k}>
            {caption(k)}
            <input type="number" name={k} min="1" defaultValue={r[k]} />
          </label>
        ))}
        <button>{tr('Сохранить')}</button>
      </form>
    ),
  }
  return (
    <Grid
      rows={[...q.data].sort((a, b) => b.created_at?.localeCompare(a.created_at))}
      actions={actions[table]}
    >
      {table === 'profiles' && (
        <button
          className="action"
          onClick={() => {
            const user_id = prompt(tr('ID пользователя'))
            if (user_id) {
              const body = prompt(tr('Текст уведомления'))
              if (body) call(supabase.from('notifications').insert({ user_id, body }))
            }
          }}
        >
          {tr('Уведомить')}
        </button>
      )}
    </Grid>
  )
}
