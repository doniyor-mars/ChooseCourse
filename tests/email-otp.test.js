import test from 'node:test'
import assert from 'node:assert/strict'
import {syncEmail,emailSettings} from '../scripts/email-otp.mjs'

test('OTP setup is read-only by default and applies only mail fields with readback', async()=>{
  const methods=[]
  const profile={mailer_autoconfirm:false,mailer_otp_length:8}
  const options={url:'https://abcdefghijklmnopqrst.supabase.co',token:'test',request:async(url,init)=>{
    assert.equal(url,'https://api.supabase.com/v1/projects/abcdefghijklmnopqrst/config/auth')
    methods.push(init.method)
    if(init.method==='PATCH'){
      const change=JSON.parse(init.body)
      assert.deepEqual(Object.keys(change).sort(),['mailer_otp_length','mailer_subjects_confirmation','mailer_subjects_magic_link','mailer_templates_confirmation_content','mailer_templates_magic_link_content'])
      assert.equal(change.mailer_otp_length,6)
      for(const name of ['confirmation','magic_link']){
        const body=change['mailer_templates_'+name+'_content']
        assert.ok(body.includes('{{ .Token }}'))
        assert.doesNotMatch(body,/ConfirmationURL|href/i)
      }
      Object.assign(profile,change)
    }
    return {ok:true,json:async()=>profile}
  }}
  assert.equal(await syncEmail(options),'different')
  assert.deepEqual(methods,['GET'])
  assert.equal(await syncEmail({...options,apply:true}),'verified')
  assert.deepEqual(methods,['GET','GET','PATCH','GET'])
  assert.equal(await syncEmail({...options,apply:true}),'verified')
  assert.equal(methods.filter(m=>m==='PATCH').length,1)
})

test('OTP setup cannot silently claim remote success or disable confirmation',async()=>{
  assert.equal(await syncEmail({apply:true}),'offline')
  const current=await emailSettings()
  for(const flags of [{mailer_autoconfirm:true},{mailer_autoconfirm:false,hook_send_email_enabled:true}]){
    const status=await syncEmail({url:'https://abcdefghijklmnopqrst.supabase.co',token:'test',apply:true,
      request:async(_,init)=>{
        assert.equal(init.method,'GET')
        return {ok:true,json:async()=>({...current,...flags})}
      }})
    assert.equal(status,'blocked')
  }
})
