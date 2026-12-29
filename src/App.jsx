import { tr, changeLanguage, language } from './i18n.js'
import { Moon, Sun, MapPinned, Scale, Sparkles, LibraryBig, School, MapPin } from 'lucide-react'
import { useEffect, useState, useLayoutEffect } from 'react'
import { read, save } from './lib/storage'
import Library from './components/Library'
import { Private } from './components/Session'
import { lazy, Suspense } from 'react'
import { Link, Route, Routes, Navigate } from 'react-router-dom'
import { LogIn, UserRound } from 'lucide-react'
import Session from './components/Session'
import { useAccount } from './lib/account'
import { useScrollReveal } from './lib/motion'
import { LazyMotion, domMax, MotionConfig, m } from 'motion/react'
import Home from './pages/Home'
import Seo from './components/Seo'
import { Opening, SymbolBook } from './components/Opening'
import { useLocation, useNavigationType } from 'react-router-dom'
const Public = lazy(() => import('./pages/Public'))
import { useLibrary } from './lib/library'
import { Heart } from 'lucide-react'
const Favorites = lazy(() => import('./pages/Favorites'))
const Compare = lazy(() => import('./pages/Compare'))
const Admin = lazy(() => import('./pages/Admin'))
const Owner = lazy(() => import('./pages/Owner'))
const Assistant = lazy(() => import('./pages/Assistant'))
const Profile = lazy(() => import('./pages/Profile'))
const Branch=lazy(()=>import('./pages/Branch'))
const Suggest=lazy(()=>import('./pages/Discovery').then(m=>({default:m.Suggest})))
const Auth = lazy(() => import('./pages/Auth'))

function Header() {
  const [dark, set] = useState(() => document.documentElement.classList.contains('night'))
  useEffect(() => {
    const system = matchMedia('(prefers-color-scheme: dark)')
    const sync = () => {
      const preference = read('cc-dark', null)
      const next = typeof preference === 'boolean' ? preference : system.matches
      set(next)
      document.documentElement.classList.toggle('night', next)
    }
    system.addEventListener('change', sync)
    window.addEventListener('storage', sync)
    return () => {
      system.removeEventListener('change', sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const { user, role } = useAccount()
  const current = useLocation()
  const city =
    current.pathname === '/'
      ? (new URLSearchParams(current.search).get('city') ?? read('cc-city', 'Ташкент'))
      : null
  const mapParams=new URLSearchParams(current.pathname==='/'?current.search:'')
  mapParams.set('place','map')
  const { favorites, comparison } = useLibrary()
  const active=current.pathname==='/'?(mapParams.has('place')&&new URLSearchParams(current.search).has('place')?'map':'courses'):current.pathname.split('/')[1]
  const lens=key=>active===key&&<m.i aria-hidden="true" className="nav-lens" layoutId="dock-lens" transition={{type:'spring',stiffness:490,damping:38}}/>
  return (
    <header className="site-head orbit">
      <Link className="brand" to="/">
        <SymbolBook />
        ChooseCourse
      </Link>
      <nav data-section={current.pathname.split('/')[1] || (new URLSearchParams(current.search).has('place')?'map':'courses')}>
        {city != null && (
          <button
            className="city-focus"
            onClick={() => {
              const input = document.querySelector('.finder select')
              input?.focus()
              if (input?.showPicker && navigator.userActivation?.isActive) {
                try {
                  input.showPicker()
                } catch (error) {
                  console.warn('Native picker unavailable', error.name)
                }
              }
            }}
          >
            <MapPin />
            <span className="header-city" title={city}>{city || tr('Все города')}</span>
          </button>
        )}
        <div className="dock glass" onPointerMove={e=>{
          if(e.pointerType==='mouse'){
            const rect=e.currentTarget.getBoundingClientRect()
            e.currentTarget.style.setProperty('--ray',(e.clientX-rect.left)+'px')
          }
        }}>
        <Link to="/courses">
          {lens('courses')}<LibraryBig />
          {tr('Каталог')}
        </Link>
        <Link to={'/?'+mapParams} title={tr('Карта')} aria-label={tr('Карта')}>
          {lens('map')}<MapPinned />
          <span className="mobile-label">{tr('Карта')}</span>
        </Link>
        <Link to="/ai" title="ChooseCourse AI">
          {lens('ai')}<Sparkles />
          AI
        </Link>
        <Link to="/centers">
          {lens('centers')}<School />
          {tr('Центры')}
        </Link>
<Link title={tr('Сравнить')} to="/compare" aria-label={tr('Сравнение ·') + ' ' + comparison.length + '/4'}>
          {lens('compare')}<Scale />
          <span className="mobile-label">{tr('Сравнить')}</span>
          {comparison.length > 0 && (
            <span>
              {comparison.length}/4
            </span>
          )}
        </Link>
        <Link title={tr('Избранное')} to="/favorites" aria-label={tr('Избранное')}>
          {lens('favorites')}<Heart />
          <span className="mobile-label">{tr('Избранное')}</span>
          {favorites.length > 0 && <b>{favorites.length}</b>}
        </Link>
</div>
        <select aria-label={tr('Язык')} value={language} onChange={(e) => changeLanguage(e.target.value)}>
          <option value="ru">RU</option>
          <option value="uz">UZ</option>
          <option value="en">EN</option>
        </select>
        <button
          aria-label={dark ? tr('Светлая тема') : tr('Тёмная тема')}
          onClick={() => {
            const change = () => {
              set(!dark)
              save('cc-dark', !dark)
              document.documentElement.classList.toggle('night', !dark)
            }
            if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches)
              document.startViewTransition(change)
            else change()
          }}
        >
          {dark ? <Sun /> : <Moon />}
        </button>
{['admin', 'moderator'].includes(role) && <Link to="/admin">{tr('Управление')}</Link>}
        <Link aria-label={user ? tr('Профиль') : tr('Войти')} to={user ? '/profile' : '/auth'}>
          {user ? <UserRound /> : <LogIn />}
          <span className="account-label">{user ? tr('Профиль') : tr('Войти')}</span>
        </Link>
      </nav>
    </header>
  )
}
export default function App() {
  const { pathname, search, hash } = useLocation()
  const navigation = useNavigationType()
  useScrollReveal(pathname)
  const landing = new URLSearchParams(search)
  const callback = pathname==='/' && (landing.has('code') || landing.has('token_hash') || landing.has('error_description') || hash.includes('error_description='))
  useLayoutEffect(() => {
    if (navigation !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, navigation])
  return (
    <MotionConfig reducedMotion="user"><LazyMotion features={domMax} strict>
    <Opening />
    <Session>
      <Library>
        <div className="app-layout mx-auto max-w-7xl px-4 sm:px-8 pb-24">
          <Header />
          {/^\/(admin|profile|compare|auth|ai|owner|favorites)(\/|$)/.test(pathname) && <Seo hidden />}
          <Suspense fallback={<div className="panel skeleton" role="status" aria-label={tr('Загрузка…')} />}>
            <m.div key={pathname} className="page-frame" initial={{opacity:0}} animate={{opacity:1}} transition={{duration:.16}}>
            <Routes>
              <Route
                path="/"
                element={
                  <>
                    <Seo />
                    {callback?<Navigate replace to={'/auth/callback'+search+hash}/>:<Home key={landing.has('place') ? 'map' : 'home'} />}
                  </>
                }
              />
              <Route path="/courses/:key?" element={<Public type="courses" />} />
              <Route path="/course/:key" element={<Public type="course" />} />
              <Route path="/centers/:key?" element={<Public type="centers" />} />
              <Route path="/:city/:district?" element={<Public type="areas" />} />
              <Route path="/favorites" element={<Favorites />} />
              <Route path="/compare" element={<Compare />} />
              <Route
                path="/admin"
                element={
                  <Private roles={['admin', 'moderator']}>
                    <Admin />
                  </Private>
                }
              />
              <Route
                path="/profile"
                element={
                  <Private>
                    <Profile />
                  </Private>
                }
              />
              <Route
                path="/owner"
                element={
                  <Private>
                    <Owner />
                  </Private>
                }
              />
              <Route path="/branch/:key" element={<Branch/>}/><Route path="/suggest" element={<Private><Suggest/></Private>}/><Route path="/ai" element={<Assistant />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/auth/:flow" element={<Auth />} />
              <Route
                path="*"
                element={
                  <main>
                    <Seo hidden name="404" />
                    <h1>404</h1>
                    {tr('Страница не найдена.')} <Link to="/">{tr('На главную')}</Link>
                  </main>
                }
              />
            </Routes>
            </m.div>
          </Suspense><footer className="mt-10"><strong>ChooseCourse</strong><Link className="action" to="/suggest">{tr("Предложить учебный центр")}</Link></footer>
        </div>
      </Library>
    </Session>
    </LazyMotion></MotionConfig>
  )
}
