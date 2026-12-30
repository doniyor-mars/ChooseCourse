import test from 'node:test'
import assert from 'node:assert/strict'
import {createOtpHandler} from '../server/otp.js'

function fixture({existing=false,code='012345',smtpError=false,beforeSend,generateError}={}){
  let time=0
  const calls=[],mail=[]
  const auth=(_,admin)=>admin?{admin:{async generateLink({type,email}){
    calls.push([type,email])
    if(generateError)return {error:generateError}
    if(existing && type==='signup')return {error:{code:'email_exists'}}
    return {data:{properties:{email_otp:code,action_link:'https://example.invalid'}}}
  }}}:{async verifyOtp({type,email,token}){
    assert.equal(type,'email')
    assert.equal(email,'user@gmail.com')
    if(token!==code)return {error:{status:403,code:token==='111111'?'otp_expired':'otp_invalid'}}
    return {data:{session:{user:{email},access_token:'access',refresh_token:'refresh'}}}
  }}
  const handler=createOtpHandler({},auth,()=>({async sendMail(msg){
    await beforeSend?.()
    if(smtpError)throw Error(code)
    mail.push(msg)
    return {accepted:[msg.to]}
  }}),()=>time)
  async function run(action,token,email='User@gmail.com'){
    const res={setHeader(){},status(n){this.n=n;return this},json(body){return [this.n,body]}}
    return handler({headers:{'content-type':'application/json'},method:'POST',body:{action,email,...(token?{token}:{})}},res)
  }
  return {run,calls,mail,advance:()=>{time+=61000}}
}
for(const existing of [false,true])test('OTP registration, login and resend existing='+existing,async()=>{
  const {run,calls,mail,advance}=fixture({existing})
  assert.deepEqual(await run('send'),[200,{sent:true}])
  assert.equal(calls.at(-1)[0],existing?'magiclink':'signup')
  assert.equal(mail[0].to,'user@gmail.com')
  assert.match(mail[0].text,/012345/)
  assert.doesNotMatch(mail[0].text,/https?:|localhost/)
  assert.equal((await run('resend'))[0],429)
  assert.deepEqual(await run('verify','111111'),[400,{code:'otp_expired'}])
  for(let i=0;i<4;i++)assert.deepEqual(await run('verify','222222'),[400,{code:'otp_invalid'}])
  assert.equal((await run('verify','012345'))[0],429)
  advance()
  assert.equal((await run('resend'))[0],200)
  assert.equal(mail.length,2)
  assert.deepEqual(await run('verify','012345'),[200,{access_token:'access',refresh_token:'refresh'}])
})
test('Missing admin key is diagnosed on every retry without consuming delivery quota',async t=>{
  const log=t.mock.method(console,'warn',()=>{})
  const handler=createOtpHandler({VITE_SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:''})
  const req={method:'POST',headers:{'content-type':'application/json'},body:{action:'send',email:'user@example.com'}}
  const res={setHeader(){},status(n){this.n=n;return this},json(body){return [this.n,body]}}
  for(let i=0;i<2;i++)assert.deepEqual(await handler(req,res),[503,{code:'otp_unavailable'}])
  assert.equal(log.mock.calls[0].arguments[1].stage,'missing_SUPABASE_SERVICE_ROLE_KEY')
})

test('Failed deliveries release reservations, concurrent sends and successful resends stay limited',async t=>{
  const log=t.mock.method(console,'warn',()=>{})
  let failures=7
  const {run,mail}=fixture({beforeSend:()=>{
    if(failures-->0)throw Object.assign(Error('private token 012345'),{code:'EAUTH',responseCode:535})
  }})
  for(let i=0;i<7;i++)assert.equal((await run('send'))[0],503)
  const [first,duplicate]=await Promise.all([run('send'),run('resend')])
  assert.equal(first[0],200)
  assert.equal(duplicate[0],429)
  assert.equal((await run('resend'))[0],429)
  assert.equal(mail.length,1)
  assert.deepEqual(log.mock.calls[0].arguments[1],{stage:'smtp_send',code:'EAUTH',status:535})
  const broken=fixture({generateError:{code:'private token 012345',status:401}})
  for(let i=0;i<2;i++)assert.equal((await broken.run('send'))[0],503)
  assert.doesNotMatch(JSON.stringify(log.mock.calls.map(c=>c.arguments)),/private|012345|@/)
})
test('Invalid inputs, provider length and SMTP failures never disclose the token',async t=>{
  const log=t.mock.method(console,'warn',()=>{})
  const {run,calls,mail}=fixture({code:'01234567'})
  assert.equal((await run('send',null,'bad'))[0],400)
  assert.equal((await run('verify','12345'))[0],400)
  assert.equal(calls.length,0)
  assert.deepEqual(await run('send'),[503,{code:'otp_length'}])
  assert.deepEqual(log.mock.calls[0].arguments[1],{stage:'otp_length',expected:6,received:8})
  assert.equal(mail.length,0)
  assert.deepEqual(await fixture({smtpError:true}).run('send'),[503,{code:'send_failed'}])
})

test('Vercel OTP uses shared limits before contacting Auth and fails closed', async t=>{
 const config={VERCEL:'1',VITE_SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test'}
 const original=globalThis.fetch
 t.after(()=>{globalThis.fetch=original})
 let invoked=false
 const handler=createOtpHandler(config,()=>{invoked=true})
 async function send(value){
   let payload
   globalThis.fetch=async (url,init)=>{
     assert.equal(new URL(url).pathname,'/rest/v1/rpc/reserve_otp')
     payload=JSON.parse(init.body)
     return Response.json(value)
   }
   const res={setHeader(k,v){this[k]=v},status(n){this.code=n;return this},json(){return this}}
   await handler({method:'POST',headers:{'content-type':'application/json','x-real-ip':'192.0.2.1'},body:{action:'send',email:'test@example.org'}},res)
   assert.match(payload.address_hash,/^[a-f0-9]{64}$/)
   assert.match(payload.ip_hash,/^[a-f0-9]{64}$/)
   assert.equal(payload.verifying,false)
   assert.equal(invoked,false)
   return res
 }
 const limited=await send(56)
 assert.equal(limited.code,429)
 assert.equal(limited['Retry-After'],'56')
 assert.equal((await send(null)).code,503)
})
