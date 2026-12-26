import {Link,useLocation} from 'react-router-dom'
import { caption } from '../lib/captions'
import { tr } from '../i18n.js'
import { useState } from 'react'
import { useAccount, useRows, useAction, result, message } from '../lib/account'
import { supabase } from '../lib/supabase'
export default function Reviews({ center, mine = false, owner = false, moderate = false }) {
  const location=useLocation()
  const { user } = useAccount(),
    act = useAction()
  const [rating, filter] = useState(''),
    [sort, order] = useState('created_at'),
    [edit, set] = useState(null)
  const q = useRows('feedback', center ? { center_id: center } : {})
  const rows = (q.data || []).filter((r) => !mine || r.isMine),
    published = rows.filter((r) => r.status === 'published')
  const own = rows.find((r) => r.isMine)
  const mutate = (fn) => act(() => result(fn))
  const decide = (r, decision, answer) =>
    mutate(supabase.rpc('review_action', { record_id: r.id, decision, answer }))
  async function submit(e) {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget))
    const table = supabase.from('feedback')
    if (
      await mutate(
        edit ? table.update(values).eq('id', edit.id) : table.insert({ ...values, center_id: center }),
      )
    )
      set(null)
  }
  if (q.error) return <p>{message(q.error)}</p>
  return (
    <section className="stack">
      <h2>{tr('Отзывы ChooseCourse')}</h2>
      {q.isPending ? tr('Загрузка…') : !rows.length ? tr('Пока нет отзывов') : null}
      {!user && center && <Link className="school" to={'/auth?next='+encodeURIComponent(location.pathname+location.search)}>{tr('Войти и оставить отзыв')}</Link>}
      {!!published.length && center && (
        <>
          <b>
            ★ {(published.reduce((s, x) => s + x.rating, 0) / published.length).toFixed(1)} ·{' '}
            {published.length}
          </b>
          {[5, 4, 3, 2, 1].map((n) => (
            <label key={n}>
              {n} ★ <meter max={published.length} value={published.filter((r) => r.rating === n).length} />{' '}
              {published.filter((r) => r.rating === n).length}
            </label>
          ))}
        </>
      )}
      {rows.length>0 && <div className="row">
        <select aria-label={tr('Звёзды')} onChange={(e) => filter(e.target.value)}>
          <option value="">{tr('Все оценки')}</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <select aria-label={tr('Порядок отзывов')} onChange={(e) => order(e.target.value)}>
          <option value="created_at">{tr('Новые')}</option>
          <option value="helpful">{tr('Полезные')}</option>
          <option value="rating">{tr('Высокие оценки')}</option>
        </select>
      </div>}
      {user && ((center && !own && !owner) || edit) && (
        <form key={edit?.id} onSubmit={submit} className="stack">
          <label>
            {tr('Оценка')}
            <select name="rating" defaultValue={edit?.rating}>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          {['body', 'pros', 'cons'].map((k, i) => (
            <label key={k}>
              {[tr('Отзыв'), tr('Преимущества'), tr('Недостатки')][i]}
              <textarea
                name={k}
                required={!i}
                minLength={i ? 0 : 5}
                maxLength={i ? 800 : 3000}
                defaultValue={edit?.[k]}
              />
            </label>
          ))}
          <button className="primary">{tr('Отправить на модерацию')}</button>
        </form>
      )}
      {rows
        .filter((r) => !rating || r.rating === Number(rating))
        .sort((a, b) =>
          sort === 'created_at' ? b.created_at.localeCompare(a.created_at) : b[sort] - a[sort],
        )
        .map((r) => (
          <section className="panel stack" key={r.id}>
            <b>
              ★ {r.rating} · {caption(r.status)}
            </b>
            <p>{r.body}</p>
            {r.pros && <p>+ {r.pros}</p>}
            {r.cons && <p>− {r.cons}</p>}
            {r.reply && (
              <blockquote>
                {tr('Ответ центра ·')} {r.reply}
              </blockquote>
            )}
            <div className="row">
              {r.isMine ? (
                <>
                  <button onClick={() => set(r)}>{tr('Редактировать')}</button>
                  <button
                    onClick={() =>
                      confirm(tr('Удалить отзыв?')) &&
                      mutate(supabase.from('feedback').delete().eq('id', r.id))
                    }
                  >
                    {tr('Удалить')}
                  </button>
                </>
              ) : (
                user &&
                r.status === 'published' && (
                  <>
                    <button onClick={() => mutate(supabase.from('votes').insert({ feedback_id: r.id }))}>
                      {tr('Полезно ·')} {r.helpful}
                    </button>
                    <button
                      onClick={() => {
                        const reason = prompt(tr('Причина жалобы'))
                        if (reason) mutate(supabase.from('reports').insert({ feedback_id: r.id, reason }))
                      }}
                    >
                      {tr('Пожаловаться')}
                    </button>
                  </>
                )
              )}
              {moderate && (
                <>
                  <button onClick={() => decide(r, 'published')}>{tr('Опубликовать')}</button>
                  <button onClick={() => decide(r, 'rejected')}>{tr('Отклонить')}</button>
                </>
              )}
              {owner && (
                <button
                  onClick={() => {
                    const a = prompt(tr('Ответ центра'), r.reply || '')
                    if (a) decide(r, 'reply', a)
                  }}
                >
                  {tr('Ответить')}
                </button>
              )}
            </div>
          </section>
        ))}
    </section>
  )
}
