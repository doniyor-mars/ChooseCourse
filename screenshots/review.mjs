import { chromium } from 'playwright'
import {readFileSync,existsSync,statSync} from 'node:fs'
import {resolve} from 'node:path'
import {argv} from 'node:process'
const data=JSON.parse(readFileSync('directory-browser.local','utf8'))
const byId=new Map(data.centers.map(c=>[c.id,c]))
data.courses=data.courses.slice(0,110).map(c=>({...c,centers:byId.get(c.center_id)}))
data.centers=data.centers.filter(c=>data.courses.some(v=>v.center_id===c.id))
const target='http://127.0.0.1:4197'
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const browser=await chromium.launch(existsSync(edge)?{executablePath:edge}:{})
const user={id:'10000000-0000-4000-8000-000000000004',email:'student@example.invalid',app_metadata:{provider:'email'},user_metadata:{},aud:'authenticated',role:'authenticated'}
const session={user,expires_in:3600,refresh_token:'local-test',token_type:'bearer',access_token:['header',Buffer.from(JSON.stringify({sub:user.id,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'test'].join('.')}
const c=data.courses[0],b=data.centers.find(x=>x.branches?.length)
const routes={home:'/',auth:'/auth',ai:'/ai',compare:'/compare?ids='+data.courses.slice(0,3).map(c=>c.id).join(','),favorites:'/favorites',centers:'/centers',center:'/centers/'+c.center_id,course:'/course/'+c.id,courses:'/courses',category:'/courses/languages',branch:'/branch/'+b.branches[0].id,area:'/tashkent',missing:'/not/here/now',profile:'/profile',admin:'/admin',owner:'/owner',suggest:'/suggest'}
try{
for(const [name,path] of Object.entries(routes)){
if(!argv.includes('all')&&!argv.includes(name))continue
const page=await browser.newPage({locale:'ru-RU',baseURL:target,deviceScaleFactor:0.72,viewport:{width:1440,height:1100},reducedMotion:argv.includes('reduce')?'reduce':'no-preference'})
const role=name==='owner'?'owner':'admin'
page.on('pageerror',e=>console.log('ERROR',name,e.message.slice(0,90)))
await page.route('**/*',r=>{
const u=new URL(r.request().url()),path=u.pathname,k=path.split('/').at(-1)
if(path.startsWith('/rest/v1/')){
let rows=data[k]||[]
if(k==='profiles')rows=[{id:user.id,role,private_history:false}]
if(k==='user_library')rows=[{id:user.id,history:[],favorites:[],comparison:[]}]
const start=Number(u.searchParams.get('offset')||0)
const slice=rows.slice(start,start+Number(u.searchParams.get('limit')||500))
return r.fulfill({json:r.request().headers().accept?.includes('object')?rows[0]||{}:slice,headers:{'access-control-expose-headers':'Content-Range','content-range':(slice.length?start+'-'+(start+slice.length-1):'*')+'/'+rows.length}})}
if(path.startsWith('/auth/v1/'))return r.fulfill({json:k==='settings'?{external:{google:true,email:true}}:k==='token'?session:user})
if(u.origin!==target)return r.abort()
let f=resolve('dist','.'+path)
return r.fulfill({path:existsSync(f)&&statSync(f).isFile()?f:resolve('dist/index.html')})
})
if(argv.includes('dark'))await page.addInitScript(()=>localStorage.setItem('cc-dark','true'))
if(['profile','admin','owner','suggest'].includes(name)){
await page.goto('/auth')
await page.getByLabel('Электронная почта').fill(user.email,{timeout:4000})
await page.getByLabel('Пароль',{exact:true}).fill('Local-test-1')
await page.locator('form .primary').click()
await page.waitForURL('**/profile',{timeout:4000}).catch(()=>{})
}
await page.goto(path)
await page.waitForTimeout(850)
if(name==='home')await page.locator('.course').first().waitFor({timeout:6500})
await page.evaluate(()=>document.fonts.ready)
const issues=[]
for(const width of argv.includes('all')?[1440,1152,820,390,320]:[1440,390]){
await page.setViewportSize({width,height:width<500?900:1100})
await page.waitForTimeout(90)
const diff=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
if(diff>1)issues.push([width,diff])
if([1440,390].includes(width))await page.screenshot({path:'screenshots/'+argv[2]+'-'+name+width+'.jpg',quality:87})
if(argv.includes('dialogs')&&name==='home'){
 await page.getByRole('button',{name:'Все категории',exact:true}).click({timeout:3000})
 await page.waitForTimeout(330)
 await page.screenshot({path:'screenshots/menu'+width+'.jpg'})
 await page.keyboard.press('Escape')
 if(width===390){
 await page.getByRole('button',{name:'Показать фильтры'}).click({timeout:3000})
 await page.waitForTimeout(350)
 await page.screenshot({path:'screenshots/filter'+width+'.jpg'})
 }
}
}
console.log(name,page.url().split('/')[3]?.slice(0,12),await page.locator('h1').first().textContent({timeout:700}).catch(()=>'-'),JSON.stringify(issues))
await page.close()
}
}finally{await browser.close()}
