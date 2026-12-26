import {chromium} from 'playwright'
import {env,loadEnvFile} from 'node:process'
loadEnvFile()
const url=env.VITE_SUPABASE_URL
if(url!=='https://jasiixmhdbrarmevkkrb.supabase.co')throw Error('Unexpected project')
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'})
try{
const p=await browser.newPage()
p.on('requestfailed',r=>console.log(new URL(r.url()).pathname,r.failure()?.errorText))
p.on('response',r=>console.log(new URL(r.url()).pathname,r.status()))
await p.setContent('<title>ChooseCourse Auth diagnostics</title>')
console.log(await p.evaluate(async ({url,key})=>{
const email='cc-check-'+crypto.getRandomValues(new Uint32Array(4)).join('-')+'@example.invalid', password=crypto.getRandomValues(new Uint32Array(4)).join('-')
return Promise.all(['settings','token?grant_type=password','signup','recover','authorize?provider=google&redirect_to='+encodeURIComponent(location.origin+'/auth/callback')].map(async path=>{
const post=/token|signup|recover/.test(path)
try{
const r=await fetch(url+'/auth/v1/'+path,{method:post?'POST':'GET',headers:{apikey:key,'Content-Type':'application/json'},body:post?JSON.stringify(path==='recover'?{email}:{email,password}):undefined,redirect:'manual',signal:AbortSignal.timeout(9000)})
const d=await r.json().catch(()=>({}))
return [path.split('?')[0],r.status,d.error_code,d.external?.google,d.external?.email,d.disable_signup,d.mailer_autoconfirm]
}catch(e){return [path.split('?')[0],e.name]}
}))
},{url,key:env.VITE_SUPABASE_ANON_KEY}))
}finally{await browser.close()}

