import { createClient } from '@supabase/supabase-js'
import { randomBytes, createHash } from 'node:crypto'
import nodemailer from 'nodemailer'
import { z } from 'zod'

const email = z.string().trim().toLowerCase().max(254).pipe(z.email())
const payload = z.union([
  z.strictObject({ action: z.enum(['send','resend']), email }),
  z.strictObject({ action: z.literal('verify'), email, token: z.string().regex(/^\d{6}$/) }),
])

const safeCodes=new Set([
  'EAUTH','ECONNECTION','ESOCKET','ETIMEDOUT','EDNS','EENVELOPE','EMESSAGE','ETLS',
  'unexpected_failure','not_admin','bad_jwt','signup_disabled','email_provider_disabled',
  'over_request_rate_limit','over_email_send_rate_limit','weak_password','email_address_invalid',
])

function report(stage,error) {
  // Never serialize provider errors: messages, SMTP responses and headers may contain credentials.
  const status=error?.responseCode ?? error?.status
  console.warn('Email OTP', {
    stage,
    code:safeCodes.has(error?.code)?error.code:undefined,
    status:Number.isInteger(status) && status>=100 && status<=599 ? status:undefined,
  })
}

function client(config, admin) {
  const key=admin ? config.SUPABASE_SERVICE_ROLE_KEY?.trim() : config.VITE_SUPABASE_ANON_KEY
  if(!key || !config.VITE_SUPABASE_URL) {
    report(!config.VITE_SUPABASE_URL?'missing_url':admin?'missing_SUPABASE_SERVICE_ROLE_KEY':'missing_anon_key')
    return null
  }
  return createClient(config.VITE_SUPABASE_URL, key, {
    auth: { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false },
    global: { fetch:(url,init)=>fetch(url,{...init,signal:AbortSignal.timeout(12000)}) },
  }).auth
}

export function gmail(config) {
  if(config.SMTP_HOST!=='smtp.gmail.com' || config.SMTP_PORT!=='465' || config.SMTP_SECURE!=='true'
    || !email.safeParse(config.SMTP_USER).success || !config.SMTP_PASS?.trim()) throw Error('SMTP configuration')
  return nodemailer.createTransport({
    host:config.SMTP_HOST, port:465, secure:true,
    auth:{user:config.SMTP_USER, pass:config.SMTP_PASS.replace(/\s/g,'')},
    connectionTimeout:6000, greetingTimeout:5000, socketTimeout:9000,
    disableFileAccess:true, disableUrlAccess:true,
  })
}

async function generate(admin,address) {
  // Signup reissues the confirmation OTP for unconfirmed users. Never assign
  // a password chosen by an unverified caller to someone else's mailbox.
  const signup=await admin.generateLink({
    type:'signup',email:address,password:randomBytes(32).toString('base64url')+'aA1!',
  })
  if (['email_exists','user_already_exists'].includes(signup.error?.code))
    return admin.generateLink({type:'magiclink',email:address})
  return signup
}

export function createOtpHandler(config, auth=client, transport=gmail, now=Date.now) {
  const limits=new Map()
  const sending=new Set()
  function consume(key,max,ttl,reservations) {
    const time=now()
    if(limits.size>=10000) {
      for(const [k,v] of limits) if(v.until<=time) limits.delete(k)
      if(limits.size>=10000 && !limits.has(key)) return 60
    }
    let entry=limits.get(key)
    if(!entry || entry.until<=time) {
      entry={count:0,until:time+ttl}
      limits.set(key,entry)
    }
    if(entry.count>=max) return Math.ceil((entry.until-time)/1000)
    entry.count++
    reservations?.push(entry)
    return 0
  }
  return async (req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    const fail=(status,code)=>res.status(status).json({code})
    if(req.method!=='POST') return fail(405,'method')
    if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')) return fail(415,'format')
    const origin=req.headers.origin
    if(origin && (!URL.canParse(origin)||new URL(origin).host!==req.headers.host)) return fail(403,'origin')
    const parsed=payload.safeParse(req.body)
    if(!parsed.success) return fail(400,'invalid_input')
    const {email:address,action,token}=parsed.data
    const verify=action==='verify'
    const ip=(config.VERCEL && req.headers['x-real-ip']) || req.socket?.remoteAddress || 'unknown'
    const id=createHash('sha256').update(address).digest('hex')
    function limited(seconds) {
      res.setHeader('Retry-After',String(seconds))
      return fail(429,'rate_limit')
    }
    // IP protection counts every request. Roll back address and delivery quotas
    // on infrastructure failures, keeping reservations during network calls.
    const retry=consume('ip:'+ip,30,60000)
    if(retry) return limited(retry)
    if(!verify && sending.has(id)) return limited(2)
    const reservations=[]
    let stage='supabase_client'
    if(!verify) sending.add(id)
    try {
      if(config.VERCEL || config.OTP_SHARED_LIMITS==='true'){
        stage='shared_limits'
        const key=config.SUPABASE_SERVICE_ROLE_KEY
        if(!key || !config.VITE_SUPABASE_URL?.startsWith('https://')) return fail(503,'otp_unavailable')
        const db=createClient(config.VITE_SUPABASE_URL,key,{auth:{persistSession:false,autoRefreshToken:false}})
        const {data:delay,error}=await db.rpc('reserve_otp',{
          ip_hash:createHash('sha256').update(String(ip)).digest('hex'),address_hash:id,verifying:verify
        }).abortSignal(AbortSignal.timeout(4500))
        if(error || !Number.isSafeInteger(delay) || delay<0) return fail(503,'otp_unavailable')
        if(delay) return limited(delay)
      }
      const provider=auth(config,!verify)
      if(!provider) return fail(503,'otp_unavailable')
      if(verify) {
        const wait=consume('attempt:'+id,5,600000,reservations)
        if(wait) return limited(wait)
        stage='supabase_verify'
        const {data,error}=await provider.verifyOtp({email:address,token,type:'email'})
        if(error && !['otp_invalid','otp_expired'].includes(error.code)) {
          report(stage,error)
          if(error.status===429) return limited(60)
          if(!error.status || error.status>=500 || error.status===401) return fail(503,'verify_failed')
        }
        reservations.length=0
        const session=data?.session
        if(error || !session?.user || !session.access_token || !session.refresh_token)
          return fail(400,error?.code==='otp_invalid'?'otp_invalid':'otp_expired')
        limits.delete('attempt:'+id)
        return res.status(200).json({access_token:session.access_token,refresh_token:session.refresh_token})
      }
      const wait=consume('send:'+id,1,60000,reservations)
        || consume('hour:'+id,6,3600000,reservations)
        || consume('mail:'+ip,20,3600000,reservations)
      if(wait) return limited(wait)
      stage='smtp_config'
      const mail=transport(config)
      stage='supabase_generate'
      const {data,error}=await generate(provider.admin,address)
      if(error) {
        report(stage,error)
        return error.status===429 ? limited(60) : fail(503,'send_failed')
      }
      const code=data?.properties?.email_otp
      if(typeof code!=='string' || !/^\d{6}$/.test(code)) {
        if(typeof code==='string' && /^\d{1,12}$/.test(code)){
          console.warn('Email OTP',{stage:'otp_length',expected:6,received:code.length})
        } else report('missing_or_invalid_email_otp')
        return fail(503,'otp_length')
      }
      stage='smtp_send'
      const sent=await mail.sendMail({
        from:{name:'ChooseCourse',address:config.SMTP_USER}, to:address,
        subject:'Код ChooseCourse',
        text:'Ваш код для входа в ChooseCourse: '+code+'\n\nНикому не сообщайте код. Если вы не запрашивали его, проигнорируйте письмо.',
      })
      if(!sent.accepted?.length) {
        report('smtp_rejected')
        return fail(503,'send_failed')
      }
      limits.set('send:'+id,{count:1,until:now()+60000})
      reservations.length=0
      limits.delete('attempt:'+id)
      return res.status(200).json({sent:true})
    } catch (error) {
      report(stage,error)
      return fail(503,verify?'verify_failed':'send_failed')
    } finally {
      for(const entry of reservations) entry.count--
      if(!verify) sending.delete(id)
    }
  }
}
