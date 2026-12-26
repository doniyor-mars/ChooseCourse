import { tr } from '../i18n.js'
import { useState, useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Grid } from './Data'
import { useAccount, useRows, useAction, result, message } from '../lib/account'
import { supabase } from '../lib/supabase'
const statuses = {
  new: tr('Новая'),
  seen: tr('Просмотрена'),
  processing: tr('В обработке'),
  contacted: tr('Связались'),
  trial: tr('Записан на пробный урок'),
  enrolled: tr('Зачислен'),
  cancelled: tr('Отменена'),
  rejected: tr('Отклонена'),
}
const kinds = {
  enroll: tr('Записаться'),
  trial: tr('Записаться на пробный урок'),
  contact: tr('Связаться с центром'),
}
function mask(s) {
  const digits = s.replace(/\D/g, '').replace(/^998/, '').slice(0, 9)
  return (
    '+998 ' +
    [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 7), digits.slice(7)].filter(Boolean).join(' ')
  )
}
export function Apply({ course, compact=false }) {
  const { user, profile } = useAccount(),
    act = useAction()
  const [kind, choose] = useState(''),
    [phone, set] = useState('+998 '),
    [busy, wait] = useState(false)
  const dialog = useRef(null)
  const [failure, error] = useState('')
  useEffect(() => {
    if (kind) dialog.current?.showModal()
  }, [kind])
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    wait(true)
    const values = Object.fromEntries(new FormData(e.currentTarget))
    const ok = await act(
      () =>
        result(
          supabase
            .from('applications')
            .insert({
              ...values,
              kind,
              phone: phone.replaceAll(' ', ''),
              consent: true,
              course_id: course.id,
              center_id: course.center_id,
              branch_id: course.branch_id || values.branch_id || null,
            }),
        ),
      tr('Заявка отправлена'),
    )
    wait(false)
    if (ok) {
      choose('')
      set('+998 ')
    } else error(tr('Не удалось выполнить действие. Проверьте данные и повторите.'))
  }
  return (
    <div className="stack">
      <div className="row">
        {Object.entries(kinds)
          .filter(([k]) => compact ? k==='enroll' : k !== 'trial' || course.trial)
          .map(([k, label]) => (
            <button
              className={k === 'enroll' ? 'primary' : 'action'}
              type="button"
              key={k}
              onClick={() => {error('');choose(k)}}
            >
              {label}
            </button>
          ))}
      </div>
      {kind && (
        <dialog
          ref={dialog}
          onCancel={() => choose('')}
          className="sheet-form panel stack"
          aria-label={kinds[kind]}
        >
          {failure && <p role="alert">{failure}</p>}
          <button className="action" onClick={() => choose('')}>
            {tr('Закрыть')}
          </button>
          <h2>
            {kinds[kind]} · {course.title}
          </h2>
          {user ? (
            <form className="stack" onSubmit={submit}>
              <label>
                {tr('Имя')}
                <input required name="name" minLength={2} maxLength={80} defaultValue={profile?.first_name} />
              </label>
              <label>
                {tr('Телефон')}
                <input
                  required
                  type="tel"
                  value={phone}
                  onChange={(e) => set(mask(e.target.value))}
                  minLength={17}
                  maxLength={17}
                  autoComplete="tel"
                />
              </label>
              {course.branches.length > 0 && course.format !== 'online' && (
                <label>
                  {tr('Филиал')}
                  <select name="branch_id" required>
                    {course.branches.map((b) => (
                      <option value={b.id} key={b.id}>
                        {[b.city, b.district, b.address].filter(Boolean).join(', ')}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                {tr('Удобное время связи')}
                <input name="preferred" maxLength={100} />
              </label>
              <label>
                {tr('Комментарий')}
                <textarea name="note" maxLength={1000} />
              </label>
              <label>
                <input type="checkbox" required /> {tr('Согласен передать контактные данные центру')}{' '}
                {course.center}
              </label>
              <button disabled={busy} className="primary">
                {tr('Отправить заявку')}
              </button>
            </form>
          ) : (
            <Link to={'/auth?next=/course/' + course.id}>{tr('Войдите для отправки заявки')}</Link>
          )}
        </dialog>
      )}
    </div>
  )
}
export default function Applications({ center, mine = false }) {
  const { user } = useAccount(),
    act = useAction()
  const q = useRows('applications', center ? { center_id: center } : mine ? { user_id: user.id } : {}),
    events = useRows('application_events'),
    courses = useRows('courses')
  const [status, set] = useState('')
  if (q.error||events.error||courses.error) return <p role="alert">{message(q.error||events.error||courses.error)}</p>
  if (!q.data) return <p>{tr('Загрузка…')}</p>
  const rows = q.data
    .filter((r) => !status || r.status === status)
    .map((r) => ({ ...r, course: courses.data?.find((c) => c.id === r.course_id)?.title }))
  const update = (r, status) =>
    act(() => result(supabase.from('applications').update({ status }).eq('id', r.id).select().single()))
  return (
    <Grid
      rows={rows}
      fields={['course', 'name', 'phone', 'kind', 'preferred', 'note', 'branch_id', 'created_at']}
      actions={(r) => (
        <div className="stack">
          {mine ? (
            <>
              {statuses[r.status]}
              {!['cancelled', 'rejected', 'enrolled'].includes(r.status) && (
                <button className="action" onClick={() => update(r, 'cancelled')}>
                  {tr('Отменить')}
                </button>
              )}
            </>
          ) : (
            <select aria-label={tr('Статус')} value={r.status} onChange={(e) => update(r, e.target.value)}>
              {Object.entries(statuses).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          )}
          <details>
            <summary>{tr('История')}</summary>
            {events.data
              ?.filter((v) => v.application_id === r.id)
              .sort((a, b) => a.created_at.localeCompare(b.created_at))
              .map((v) => (
                <p key={v.id}>
                  {new Date(v.created_at).toLocaleString()} · {statuses[v.status]}
                </p>
              ))}
          </details>
        </div>
      )}
    >
      <select aria-label={tr('Статус заявки')} onChange={(e) => set(e.target.value)}>
        <option value="">{tr('Все статусы')}</option>
        {Object.entries(statuses).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </Grid>
  )
}
