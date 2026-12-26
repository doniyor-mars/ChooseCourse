import { caption } from '../lib/captions'
import { tr } from '../i18n.js'
import Applications from '../components/Applications'
import { useState } from 'react'
import { useAccount, useRows, result, useAction, message } from '../lib/account'
import { supabase } from '../lib/supabase'
import Editor from '../components/Editor'
import Dashboard from '../components/Dashboard'
import Reviews from '../components/Reviews'
import { Grid } from '../components/Data'
export function Claims({ admin = false }) {
  const { user, role } = useAccount()
  const claims = useRows('claims', admin ? {} : { user_id: user.id }),
    centers = useRows('centers')
  const act = useAction()
  const [id, set] = useState('')
  async function send(e) {
    e.preventDefault()
    const form = e.currentTarget
    const row = Object.fromEntries(new FormData(form))
    row.center_id = id || null
    if (id) row.name = centers.data.find((c) => c.id === id).name
    if (await act(() => result(supabase.from('claims').insert(row)))) {
      form.reset()
      set('')
    }
  }
  if (!admin && !['student', 'owner'].includes(role)) return <p>{tr('Нет прав на это действие.')}</p>
  if (claims.error) return <p>{message(claims.error)}</p>
  return (
    <div className="stack">
      {!admin && (
        <form className="panel stack" onSubmit={send}>
          <h2>{tr('Добавить центр или подтвердить права')}</h2>
          <select aria-label={tr('Центр')} value={id} onChange={(e) => set(e.target.value)}>
            <option value="">{tr('Новый центр')}</option>
            {centers.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {!id && (
            <label>
              {tr('Название')}
              <input required minLength={2} name="name" />
            </label>
          )}
          <label>
            {tr('Основание владения и контакт для проверки')}
            <textarea required minLength={5} maxLength={2000} name="proof" />
          </label>
          <button className="primary">{tr('Подать заявку')}</button>
        </form>
      )}
      <Grid
        rows={claims.data || []}
        actions={
          admin
            ? (r) => (
                <div className="stack">
                  {(r.status === 'pending'
                    ? ['verified', 'rejected']
                    : r.status === 'verified'
                      ? ['suspended']
                      : r.status === 'suspended'
                        ? ['verified']
                        : []
                  ).map((decision) => (
                    <button
                      className="action"
                      key={decision}
                      onClick={() => {
                        const commentary = prompt(tr('Укажите причину решения'))
                        if (commentary)
                          act(() =>
                            result(supabase.rpc('decide_claim', { request_id: r.id, decision, commentary })),
                          )
                      }}
                    >
                      {caption(decision)}
                    </button>
                  ))}
                </div>
              )
            : null
        }
      />
    </div>
  )
}
export default function Owner() {
  const { user, role } = useAccount(),
    members = useRows('center_members', { user_id: user.id }),
    centers = useRows('centers')
  const [id, set] = useState(''),
    [tab, choose] = useState('claims')
  const allowed =
    centers.data?.filter(
      (c) => members.data?.some((m) => m.center_id === c.id) && c.verification === 'verified',
    ) || []
  const cid = role === 'owner' && (allowed.find((c) => c.id === id)?.id || allowed[0]?.id)
  return (
    <main className="work">
      <aside>
        <h2>{tr('Кабинет центра')}</h2>
        <button onClick={() => choose('claims')}>{tr('Подтверждение')}</button>
        {role === 'owner' && cid && (
          <>
            <select aria-label={tr('Центр')} value={cid} onChange={(e) => set(e.target.value)}>
              {allowed.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {Object.entries({
              centers: tr('Мой центр'),
              branches: tr('Филиалы'),
              courses: tr('Курсы'),
              applications: tr('Заявки'),
              feedback: tr('Отзывы'),
              dashboard: tr('Аналитика'),
            }).map(([k, v]) => (
              <button key={k} onClick={() => choose(k)}>
                {v}
              </button>
            ))}
          </>
        )}
      </aside>
      <section className="stack min-w-0" key={cid + tab}>
        {!cid || tab === 'claims' ? (
          <Claims />
        ) : tab === 'applications' ? (
          <Applications center={cid} />
        ) : tab === 'dashboard' ? (
          <Dashboard center={cid} />
        ) : tab === 'feedback' ? (
          <Reviews owner center={cid} />
        ) : (
          <Editor table={tab} center={cid} />
        )}
      </section>
    </main>
  )
}
