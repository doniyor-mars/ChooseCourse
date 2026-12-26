import {databasePrice,uzs} from '../lib/money'
import { tr, language, changeLanguage } from '../i18n.js'
import Applications from '../components/Applications'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { result, useAccount, useAction, useCatalog } from '../lib/account'
import { useLibrary } from '../lib/library'
import { upload } from '../lib/media'
import { save } from '../lib/storage'
import { supabase } from '../lib/supabase'
import History from '../components/History'
import Reviews from '../components/Reviews'
import Data from '../components/Data'
export default function Profile() {
  const { profile: p, user } = useAccount()
  const { history, change } = useLibrary()
  const action = useAction(),
    go = useNavigate()
  const catalog = useCatalog()
  const [params] = useSearchParams()
  const tab = params.get('tab') || 'profile'
  const avatar = useQuery({
    queryKey: ['avatar', user.id, p?.avatar],
    enabled: !!p?.avatar,
    queryFn: () => result(supabase.storage.from('avatars').createSignedUrl(p.avatar, 3600)),
  })
  if (!p)
    return (
      <div className="panel">
        {tr('Нужна настройка базы данных.')}{' '}
        <button onClick={() => action(() => result(supabase.auth.signOut()), false)}>{tr('Выйти')}</button>
      </div>
    )
  async function submit(e) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const values = Object.fromEntries(form)
    if(uzs(values.budget,2147483647)===null){
      const field=e.currentTarget.elements.budget
      field.setCustomValidity(tr('Введите цену в целых сумах от нуля.'))
      field.reportValidity()
      return
    }
    await action(async () => {
      const patch =
        tab === 'settings'
          ? {
              private_history: form.has('private_history'),
              price_alerts: form.has('price_alerts'),
              lang: values.lang,
            }
          : {
              first_name: values.first_name,
              last_name: values.last_name,
              city: values.city,
              budget: databasePrice(values.budget),
              format: values.format,
              interests: form.getAll('interests'),
            }
      if (values.avatar?.size) patch.avatar = await upload(values.avatar, user.id, true)
      if (patch.private_history) save('cc-recent-' + user.id, [])
      await result(supabase.from('profiles').update(patch).eq('id', user.id).select().single())
      if (patch.city) save('cc-city', patch.city)
      if (patch.lang && patch.lang !== language) changeLanguage(patch.lang)
    })
  }
  const links = {
    profile: tr('Мой профиль'),
    favorites: tr('Избранное'),
    compare: tr('Сравнение'),
    applications: tr('Мои заявки'),
    history: tr('История поиска'),
    reviews: tr('Мои отзывы'),
    notifications: tr('Уведомления'),
    settings: tr('Настройки'),
  }
  return (
    <main className="work">
      <aside className="stack">
        {avatar.isError && <button className="action" onClick={()=>avatar.refetch()}>{tr('Попробовать снова')}</button>}
        {avatar.data && (
          <img alt="" src={avatar.data.signedUrl} className="size-20 rounded-full object-cover" />
        )}
        <b>{user.email}</b>
        {Object.entries(links).map(([k, v]) => (
          <Link key={k} aria-current={tab===k?'page':undefined} to={['favorites', 'compare'].includes(k) ? '/' + k : '/profile?tab=' + k}>
            {v}
          </Link>
        ))}
        <Link to="/owner">{tr('Кабинет центра')}</Link>
        <button
          className="action"
          onClick={() =>
            action(async () => {
              await result(supabase.auth.signOut())
              go('/')
            }, '')
          }
        >
          {tr('Выйти')}
        </button>
      </aside>
      <section className="panel stack">
        <h1>{links[tab]}</h1>
        {tab === 'applications' && <Applications mine />}
        {tab === 'reviews' && <Reviews mine />}
        {tab === 'notifications' && <Data table="notifications" where={{ user_id: user.id }} />}
        {tab === 'history' && (
          <History
            records={history}
            update={(v) => change('history', v)}
            restore={(v) => go('/?' + new URLSearchParams(v))}
          />
        )}
        {['profile', 'settings'].includes(tab) && (
          <form className="stack" key={tab} onSubmit={submit}>
            {tab === 'profile' ? (
              <>
                <label>
                  {tr('Имя')}
                  <input name="first_name" maxLength={80} defaultValue={p.first_name} />
                </label>
                <label>
                  {tr('Фамилия')}
                  <input name="last_name" maxLength={80} defaultValue={p.last_name} />
                </label>
                <label>
                  {tr('Аватар · JPG, PNG, WebP · 2 МБ')}
                  <input name="avatar" type="file" accept="image/png,image/jpeg,image/webp" />
                </label>
                <label>
                  {tr('Город')}
                  <select name="city" defaultValue={p.city || 'Ташкент'}>
                    {(catalog.data?.cities || [p.city || 'Ташкент']).map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {tr('Интересы')}
                  <select multiple name="interests" defaultValue={p.interests || []}>
                    {catalog.data &&
                      [...catalog.data.tree].map(([id, path]) => (
                        <option key={id} value={id}>
                          {path.at(-1).name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  {tr('Бюджет, сум')}
                  <input name="budget" inputMode="numeric" onInput={e=>e.target.setCustomValidity('')} defaultValue={p.budget} />
                </label>
                <label>
                  {tr('Формат')}
                  <select name="format" defaultValue={p.format || ''}>
                    <option value="">{tr('Любой')}</option>
                    <option value="online">{tr('Онлайн')}</option>
                    <option value="offline">{tr('Офлайн')}</option>
                    <option value="hybrid">{tr('Смешанный')}</option>
                  </select>
                </label>
              </>
            ) : (
              <>
                <label>
                  {tr('Язык')}
                  <select name="lang" defaultValue={p.lang || 'ru'}>
                    <option value="ru">{tr('Русский')}</option>
                    <option value="uz">O‘zbekcha</option>
                    <option value="en">English</option>
                  </select>
                </label>
                <label>
                  <input type="checkbox" name="private_history" defaultChecked={p.private_history} />{' '}
                  {tr('Удалить историю и отключить сохранение')}
                </label>
                <label>
                  <input type="checkbox" name="price_alerts" defaultChecked={p.price_alerts} />{' '}
                  {tr('Сообщать об изменении цены')}
                </label>
                <Link to="/auth?mode=password">{tr('Изменить пароль')}</Link>
              </>
            )}
            <button className="primary">{tr('Сохранить')}</button>
          </form>
        )}
      </section>
    </main>
  )
}
