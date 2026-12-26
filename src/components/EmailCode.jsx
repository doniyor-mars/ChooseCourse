import { emailOtp } from '../lib/emailOtp'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { tr } from '../i18n'
import { supabase } from '../lib/supabase'
import { message, result, useAccount } from '../lib/account'

export default function EmailCode({ target, initialEmail, confirmedAddress = false, password }) {
  const {notify}=useAccount()
  const [email, setEmail] = useState(initialEmail)
  const [sent, setSent] = useState(confirmedAddress)
  const [deadline, setDeadline] = useState(()=>confirmedAddress ? Date.now()+60000 : 0)
  const [now, setNow] = useState(Date.now)
  const remaining = Math.max(0,Math.ceil((deadline-now)/1000))
  function cooldown(seconds=60){
    const start=Date.now()
    setNow(start)
    setDeadline(start+seconds*1000)
  }
  const [complete, setComplete] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const [verifyDeadline, setVerifyDeadline] = useState(0)
  const verifyRemaining = Math.max(0,Math.ceil((verifyDeadline-now)/1000))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(false)
  const input = useRef(null)
  const go = useNavigate()
  const counting = remaining > 0 || verifyRemaining > 0
  useEffect(() => {
    if (!counting) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [counting])

  async function request(event, verify) {
    event.preventDefault()
    if (pending.current || (verify ? attempts >= 5 || verifyRemaining > 0 : remaining > 0)) return
    const address = email.trim()
    if (verify && !/^[0-9]{6}$/.test(input.current?.value || '')) return
    pending.current = true
    setError('')
    setBusy(true)
    try {
      if (verify) {
        const tokens=await emailOtp('verify',address,input.current.value.trim())
        const data=await result(supabase.auth.setSession(tokens))
        if (!data?.session?.user) throw Error('missing session')
        try { sessionStorage.removeItem('cc-auth-next') } catch { /* optional */ }
        if(password){
          const {error}=await supabase.auth.updateUser({password})
          if(error){
            notify(message(error))
            return go('/auth?mode=password&next='+encodeURIComponent(target),{replace:true})
          }
        }
        notify(tr('Вход выполнен'))
        go(target, { replace: true })
      } else {
        await emailOtp(sent?'resend':'send',address)
        setEmail(address)
        cooldown()
        setVerifyDeadline(0)
        setAttempts(0)
        setComplete(false)
        setSent(true)
        if (input.current) input.current.value = ''
        requestAnimationFrame(() => input.current?.focus())
      }
    } catch (err) {
      if (err.status === 429) {
        if(verify){
          const start=Date.now()
          setNow(start)
          setVerifyDeadline(start+(err.retry||60)*1000)
        } else cooldown(err.retry)
      }
      if (verify && (err.code === 'otp_expired' || err.code === 'otp_invalid' || err.status === 403 || err.status === 422)) {
        setAttempts(n => n + 1)
        setError(err.code==='otp_invalid'?tr('Неверный код'):tr('Код неверен или истёк. Проверьте последнее письмо.'))
        input.current?.select()
      } else setError(message(err))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return <form aria-busy={busy} className="stack code-form" onSubmit={e => request(e, sent)}>
    {sent ? <>
      <p role="status">{tr('Код отправлен.')} {tr('Проверьте почту.')} <strong>{email}</strong> {tr('Введите шестизначный код.')}</p>
      <label>{tr('Код из письма')}
        <input ref={input} name="otp" autoComplete="one-time-code" inputMode="numeric"
          pattern="[0-9]{6}" maxLength={6} aria-invalid={!!error} aria-describedby={error?'otp-error':undefined}
          onChange={e=>{
            const field = e.currentTarget
            field.value = field.value.replace(/\D/g,'')
            setComplete(field.value.length===6)
            setError('')
          }}
          onPaste={e=>{
            e.preventDefault()
            if (busy) return
            const digits=e.clipboardData.getData('text').replace(/[\s-]/g,'')
            if (!/^\d{6}$/.test(digits)) {
              input.current.value=''
              setComplete(false)
              return setError(tr('Введите шестизначный код.'))
            }
            input.current.value=digits
            setComplete(true)
            setError('')
          }} required readOnly={busy}/>
      </label>
      {attempts >= 5 && <p role="alert">{tr('Запросите новый код.')}</p>}
    </> : <label>{tr('Электронная почта')}
      <input type="email" name="email" required autoComplete="email" readOnly={busy}
        value={email} onChange={e => setEmail(e.target.value)}/>
    </label>}
    {error && <p id="otp-error" role="alert">{error}</p>}
    <button className="primary" disabled={busy || !supabase || (sent ? !complete || attempts >= 5 || !!verifyRemaining : !!remaining)}>
      {busy ? tr('Загрузка…') : sent ? tr('Подтвердить код') : tr('Получить код')}
      {(sent ? verifyRemaining : remaining) > 0 && ' (' + (sent ? verifyRemaining : remaining) + ' s)'}
    </button>
    {sent && <>
      <button className="action" type="button" disabled={busy || !!remaining} onClick={e => request(e, false)}>
        {tr('Отправить письмо повторно')}{remaining > 0 && ' (' + remaining + ' s)'}
      </button>
      {!confirmedAddress && <button type="button" disabled={busy} onClick={() => {setSent(false); setComplete(false); setError(''); setDeadline(0)}}>{tr('Изменить адрес')}</button>}
    </>}
  </form>
}
