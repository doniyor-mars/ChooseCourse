import { tr } from '../i18n.js'
import { lazy } from 'react'
const Discovery=lazy(()=>import('./Discovery'))
const Import = lazy(() => import('../components/Import'))
import Applications from '../components/Applications'
import { Link, useSearchParams } from 'react-router-dom'
import { useAccount, useRows } from '../lib/account'
import Dashboard from '../components/Dashboard'
import Reviews from '../components/Reviews'
import Data from '../components/Data'
import Editor from '../components/Editor'
import { Claims } from './Owner'
import { columns } from '../lib/fields'
import { LayoutDashboard, Users, School, MapPin, BookOpen, Tags, Map, BadgeCheck, Inbox, MessageSquare, Flag, Search, Compass, FileUp, CalendarClock, Bell, History, Settings } from 'lucide-react'
const icons={dashboard:LayoutDashboard,profiles:Users,centers:School,branches:MapPin,courses:BookOpen,categories:Tags,districts:Map,claims:BadgeCheck,applications:Inbox,feedback:MessageSquare,reports:Flag,search_log:Search,discovery:Compass,imports:FileUp,refresh_queue:CalendarClock,notifications:Bell,audit_log:History,settings:Settings}
const pages = {
  dashboard: tr('Обзор'),
  profiles: tr('Пользователи'),
  centers: tr('Центры'),
  branches: tr('Филиалы'),
  courses: tr('Курсы'),
  categories: tr('Категории'),
  districts: tr('Города и районы'),
  claims: tr('Владение'),
  applications: tr('Заявки'),
  feedback: tr('Отзывы'),
  reports: tr('Жалобы'),
  search_log: tr('Поисковые запросы'),
  discovery:tr('Поиск центров'),imports: 'Import Center',
  refresh_queue: tr('Требует обновления'),
  notifications: tr('Уведомления'),
  audit_log: tr('Журнал действий'),
  settings: tr('Настройки'),
}
export default function Admin() {
  const { role, user } = useAccount()
  const notifications = useRows('notifications', { user_id: user.id })
  const [params] = useSearchParams()
  const allowed = Object.keys(pages).filter(
    (k) => role === 'admin' || ['feedback', 'reports', 'notifications'].includes(k),
  )
  const tab = allowed.includes(params.get('tab')) ? params.get('tab') : allowed[0]
  return (
    <main className="work">
      <aside className="admin-nav">
        {allowed.map((k) => {
          const Icon=icons[k]
          return (
          <Link key={k} aria-current={k === tab ? 'page' : undefined} to={'?tab=' + k}>
            {Icon&&<Icon size={17} aria-hidden="true"/>}
            {pages[k]}
          </Link>
        )})}
      </aside>
      <section className="stack min-w-0">
        <div className="row justify-between">
          <h1>{pages[tab]}</h1>
          <Link to="?tab=notifications">
            {tr('Уведомления ·')} {notifications.data?.filter((n) => !n.seen).length || 0}
          </Link>
        </div>
        {tab==='discovery'?<Discovery/>:tab === 'imports' ? (
          <Import />
        ) : tab === 'applications' ? (
          <Applications />
        ) : tab === 'dashboard' ? (
          <Dashboard />
        ) : tab === 'claims' ? (
          <Claims admin />
        ) : tab === 'feedback' ? (
          <Reviews moderate />
        ) : columns[tab] ? (
          <Editor key={tab} table={tab} />
        ) : (
          <Data key={tab} table={tab} />
        )}
      </section>
    </main>
  )
}
