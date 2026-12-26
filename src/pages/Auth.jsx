import { emailOtp } from '../lib/emailOtp'
import { tr } from '../i18n.js'
import EmailCode from '../components/EmailCode'
import { useState, useEffect, useRef } from 'react'
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { authRedirect } from '../lib/appUrl'
import { useAccount, result, message } from '../lib/account'

import { useQuery } from '@tanstack/react-query'
import { language } from '../i18n'
// The account provider remounts after SIGNED_IN. A PKCE code must be exchanged exactly once.
let exchange
function finish(code,flowId,token,type){
 const key=JSON.stringify([code,flowId,token,type])
 if(exchange?.key!==key){
   const request=code
     ? supabase.auth.exchangeCodeForSession(code,{flowId})
     : supabase.auth.verifyOtp({token_hash:token,type})
   // A failed exchange must be retryable; a cached rejected promise otherwise
   // traps the user in an error state for the whole cache window.
   const promise=request.catch(error=>{
     if(exchange?.key===key) exchange=undefined
     throw error
   })
   exchange={key,promise}
   setTimeout(()=>{if(exchange?.key===key)exchange=undefined},60000)
 }
 return exchange.promise
}
const titles = {
  login: tr('Войти с паролем'),
  otp: tr('Вход по коду'),
  register: tr('Регистрация'),
  signup: tr('Регистрация с паролем'),
  forgot: tr('Восстановить пароль'),
  password: tr('Изменить пароль'),
}
export default function Auth() {
  const [params] = useSearchParams()
  const {flow}=useParams()
  const code=params.get('code')
  const token=params.get('token_hash')
  const type=params.get('type')||(flow==='recover'?'recovery':'email')
  const credential=code||token
  const authError=params.get('error') || new URLSearchParams(location.hash.slice(1)).get('error')
  const mode = flow==='recover'||(token&&type==='recovery') ? 'password' : Object.hasOwn(titles, params.get('mode')) ? params.get('mode') : 'otp'
  const [emailDraft, setEmail] = useState('')
  const [failed, fail] = useState(Boolean(authError))
  const submitting=useRef(false)
  const [password, setPassword] = useState('')
  const [visible, show] = useState(false)
  const [busy, setBusy] = useState(false)
  const [resend, setResend] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [note, setNote] = useState(() =>
    authError ? (authError==='access_denied' ? tr('Вход отменён') : tr('Ссылка истекла. Запросить новую')) : '',
  )
  const { user, loading } = useAccount()
  const go = useNavigate()
  const [next] = useState(()=>{
    try{return params.get('next') || (flow && sessionStorage.getItem('cc-auth-next')) || '/profile'}
    catch{return '/profile'}
  })
  const target = /^\/(?![/\\])/.test(next) && !/[\r\n\t]/.test(next) ? next : '/profile'
  const settings=useQuery({queryKey:['auth-settings'],enabled:!['forgot','password'].includes(mode) && !!supabase && !flow && !code,staleTime:60000,retry:false,queryFn:async({signal})=>{
    const response=await fetch(import.meta.env.VITE_SUPABASE_URL+'/auth/v1/settings',{headers:{apikey:import.meta.env.VITE_SUPABASE_ANON_KEY},signal:AbortSignal.any([signal,AbortSignal.timeout(7000)])})
    if(!response.ok)throw Error('settings')
    return response.json()
  }})
  const exchanged=useRef(null)
  const [exchangeError,setExchangeError]=useState('')
  useEffect(()=>{
    if(authError || !supabase) return
    if(credential && exchanged.current!==credential){
      exchanged.current=credential
      if(token&&!['signup','email','recovery','email_change'].includes(type)){
        Promise.resolve().then(()=>setExchangeError(tr('Ссылка истекла. Запросить новую')))
        return
      }
      finish(code,params.get('sb_flow_id')||undefined,token,type).then(({data,error})=>{
        if(error || !data.session)throw error||Error('missing session')
        try{sessionStorage.removeItem('cc-auth-next')}catch{/* Storage may be unavailable. */}
        go(mode==='password'||data.redirectType==='recovery'?'/auth?mode=password':target,{replace:true})
      }).catch(err=>{
        const pkce=!!code && /code.verifier|both auth code|invalid request|pkce/i.test(err?.message||'')
        setExchangeError(
          pkce
            ? tr('Ссылка открыта на другом устройстве. Откройте письмо в браузере, где начали вход, или запросите новую ссылку на этом устройстве.')
            : err?.status===0 ? message(err) : tr('Откройте последнюю ссылку в том же браузере или запросите новую.'),
        )
      })
    }else if(!credential && !loading && user && (params.get('mode')==='confirmed'||flow==='confirm'||flow==='callback'))go(target,{replace:true})
  },[mode,params,loading,user,go,target,code,flow,authError,token,type,credential])
  if(credential && supabase && !authError) return (
    <main className="auth panel stack mx-auto max-w-md" lang={language}>
      {exchangeError ? (
        <>
          <p role="alert">{exchangeError}</p>
          <Link to={mode==='password'?'/auth?mode=forgot':'/auth'}>{tr('Попробовать снова')}</Link>
        </>
      ) : <p role="status">{tr('Загрузка…')}</p>}
    </main>
  )
  const strong = mode === 'signup' || mode === 'password'
  const strength = [
    password.length >= 8,
    password.length >= 12,
    /\d/.test(password),
    /[^a-zа-я0-9]/i.test(password),
  ].filter(Boolean).length
  async function submit(e, google = false) {
    e.preventDefault()
    const email = google ? null : new FormData(e.currentTarget.closest('form')).get('email')?.trim()
    if (submitting.current) return
    submitting.current=true
    fail(false)
    setResend('')
    setBusy(true)
    setNote('')
    try {
      if (!supabase) {fail(true);return setNote(tr('Проверьте настройки Supabase в .env и перезапустите Vite.'))}
      const auth = supabase.auth
      if(google){
        try{sessionStorage.setItem('cc-auth-next',target)}catch{/* Continue without remembered destination. */}
      }
      if (google) {
        await result(
          auth.signInWithOAuth({ provider: 'google', options: { redirectTo: authRedirect('/auth/callback') } }),
        )
        return
      }
      if (mode === 'signup' || mode==='forgot') {
        await emailOtp('send',email)
        show(false)
        return setSentTo(email)
      } else if (mode === 'password') await result(auth.updateUser({ password }))
      else {
        const data = await result(auth.signInWithPassword({ email, password }))
        if(!data.session?.user) throw Error('missing session')
      }
      go(target, { replace: true })
    } catch (err) {
      fail(true)
      if (err.code === 'email_not_confirmed') setResend(email)
      setNote(message(err))
    } finally {
      submitting.current=false
      setBusy(false)
    }
  }
  return (
    <main className="auth panel stack mx-auto max-w-md">
      {['otp','register','login','signup'].includes(mode) && <nav className="auth-tabs">
        {['otp','register'].map(k => <Link key={k} aria-current={mode===k?'page':undefined}
          onClick={()=>{setPassword(''); setSentTo(''); setResend(''); setNote(''); show(false)}}
          to={'/auth?mode='+k+'&next='+encodeURIComponent(target)}>{k==='otp'?tr('Войти'):titles.register}</Link>)}
      </nav>}
      <h1>{titles[mode]}</h1>
      {mode==='register' && <p className="auth-hint">{tr('Создайте аккаунт, чтобы сохранять курсы и отслеживать заявки.')}</p>}
      {mode === 'otp' || mode==='register' ? <EmailCode key={mode} target={target} initialEmail={emailDraft}/> :
       ['signup','login','forgot'].includes(mode) && sentTo ? <>
         <EmailCode key={sentTo} password={mode==='signup'?password:undefined} target={mode==='forgot'?'/auth?mode=password&next='+encodeURIComponent(target):target} initialEmail={sentTo} confirmedAddress/>
         <button type="button" onClick={() => {setSentTo(''); setResend(''); setNote('')}}>{tr('Изменить адрес')}</button>
       </> : mode === 'password' && !loading && !user ? (
        <Link to="/auth?mode=forgot">{tr('Ссылка истекла. Запросить новую')}</Link>
      ) : (
        <form onSubmit={submit} className="stack" key={mode}>
          {mode !== 'password' && (
            <label>
              {tr('Электронная почта')}
              <input
                required
                type="email"
                value={emailDraft}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setResend('')
                  setNote('')
                }}
                name="email"
                autoComplete="email"
              />
            </label>
          )}
          {mode !== 'forgot' && (
            <>
              <label>
                {tr('Пароль')}
                <input
                  required
                  minLength={strong ? 8 : 1}
                  name="password" type={visible ? 'text' : 'password'}
                  autoComplete={strong ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <button className="reveal" aria-pressed={visible} type="button" onClick={() => show(!visible)}>
                {visible ? tr('Скрыть пароль') : tr('Показать пароль')}
              </button>
              {strong && (
                <label>
                  {tr('Минимум 8 символов')}{' '}
                  <meter aria-label={tr('Сложность пароля')} max={4} value={strength} />
                </label>
              )}
            </>
          )}
          <button className="primary" disabled={busy || loading}>
            {busy ? tr('Загрузка…') : titles[mode]}
          </button>
        </form>
      )}
      {['otp','register','login'].includes(mode) && import.meta.env.VITE_GOOGLE_ENABLED !== 'false' && settings.data?.external?.google === true && (
        <button className="action" disabled={busy} type="button" onClick={(e) => submit(e, true)}>
          {tr('Войти через Google')}
        </button>
      )}
      {['login','otp','register'].includes(mode)&&settings.isError&&<p role="status" className="auth-hint">{tr('Не удалось проверить доступность способов входа.')} <button type="button" onClick={()=>settings.refetch()}>{tr('Попробовать снова')}</button></p>}
      {note &&  <p className="auth-feedback" role={failed?'alert':'status'}>{note}</p>}
      {(params.get('mode')==='confirmed'||flow==='confirm') && !user && !loading && !note && <p role="status">{tr('Войдите с паролем после подтверждения почты.')}</p>}
      {resend && (
        <button
          type="button"
          className="action"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await emailOtp('resend',resend)
              fail(false)
              setNote('')
              setPassword('')
              show(false)
              setSentTo(resend)
              setResend('')
            } catch (err) {
              fail(true)
              setNote(message(err))
            } finally {
              setBusy(false)
            }
          }}
        >
          {tr('Отправить письмо повторно')}
        </button>
      )}
      {Object.entries(titles)
        .filter(([k]) => ({otp:['login'],register:['signup'],login:['forgot','signup'],signup:['login'],forgot:['otp','login'],password:['otp']}[mode]).includes(k))
        .map(([k, title]) => (
          <Link
            key={k}
            to={'/auth?mode=' + k + '&next=' + encodeURIComponent(target)}
            onClick={() => {
              show(false)
              setSentTo('')
              setResend('')
              setPassword('')
              setNote('')
            }}
          >
            {title}
          </Link>
        ))}
    </main>
  )
}
