// Explicit opt-in only. Uses a fresh anonymous browser, no mocked network.
import {chromium,expect} from '@playwright/test'
import config from '../playwright.config.mjs'
import {argv} from 'node:process'
import {setTimeout as delay} from 'node:timers/promises'
const b=await chromium.launch(config.use.launchOptions)
const page=await b.newPage({baseURL:argv.includes('--default-port')?'http://localhost:5173':'http://127.0.0.1:5193',locale:'ru-RU'})
page.setDefaultTimeout(60000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('request',r=>{if(r.url().includes('generativelanguage.googleapis.com'))errors.push('client provider call')})
const body=page.locator('body')
async function ai(click){
 const [r]=await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/assistant')),click()])
 // Chromium can evict streaming response bodies on large catalog pages.
 const raw=await r.text().catch(()=>null)
 if(raw===null){
   expect(r.status()).toBe(200)
   await expect(page.locator('.ai-advice').first()).toBeVisible({timeout:35000})
   console.log('Provider response rendered in UI')
   return
 }
 const events=raw.trim().split('\n').map(s=>JSON.parse(s))
 const rows=events.filter(e=>e.item)
 console.log('Assistant',r.status(),events.at(-1)?.done===true,rows.length)
 expect(events.at(-1).done).toBe(true)
 expect(events.at(-1).advice?.length).toBeGreaterThan(0)
 expect(rows.length).toBeGreaterThan(0)
}
try{
 const prompts=['Найди футбольную академию на Чиланзаре','Хочу учить китайский язык до 700 тысяч сум','Посоветуй хорошие курсы программирования для начинающего подростка','Найди автошколы в Самарканде']
 if(argv.includes('--chat')){
 await page.goto('/ai')
 for(const prompt of prompts){
 await page.locator('textarea').fill(prompt)
 await ai(()=>page.locator('form button.primary').click())
 await expect(page.locator('.bubble').last()).toHaveText(prompt)
 await expect(page.locator('article.course').first()).toBeVisible()
 console.log(prompt,await page.locator('article .school').allTextContents())
 await delay(14500)
 }
 }
 if(argv.includes('--compare')){
 await page.goto('/compare')
 const add=async(mode,q)=>{
 await page.getByRole('button',{name:mode,exact:true}).first().click()
 await page.locator('.compare-picker input').fill(q)
 const picker=page.locator('.compare-picker select')
 await expect(picker).toBeEnabled({timeout:55000})
 await picker.selectOption({index:1})
 }
 await add('Центры','Hanyu')
 await add('Филиалы','Tezkor')
 await add('Курсы','Robify')
 await add('Курсы','Sonata')
 await expect(page.locator('.lineup .cc-mark')).toHaveCount(4)
 await page.getByText('Сохранить сравнение',{exact:true}).click()
 await page.reload()
 await expect(page.locator('.lineup .cc-mark')).toHaveCount(4,{timeout:55000})
 await page.locator('.compare-form input').first().fill('Китайский')
 await page.locator('.compare-form input').nth(1).fill('700000')
 for(const count of [4,3,2]){
   if(count!==4){
     await page.locator('.lineup button[aria-label]').last().click()
     await delay(5500)
   }
   await expect(page.locator('.lineup .cc-mark')).toHaveCount(count)
   await ai(()=>page.getByText('Сравнить с AI',{exact:true}).click())
   await expect(page.locator('.analysis section')).toHaveCount(count,{timeout:10000})
   console.log('Comparison rendered',count)
 }
 }
 if(argv.includes('--catalog')){
 await page.setViewportSize({width:390,height:844})
 for(const [q,city] of [['арабский','Ташкент'],['итальянский','Ташкент'],['футбол','Ташкент'],['автошкола','Самарканд']]){
 await page.goto('/courses?'+new URLSearchParams({search:q,city,...(q==='футбол'?{district:'7'}:{})}))
 await page.locator('article.course').first().waitFor()
 console.log(q,await page.locator('article .school').allTextContents())
 const school=page.locator('.course .school').first()
 await expect(school).toBeVisible()
 await expect(school).toHaveText(/\S/)
 const cover=page.locator('.course .brand-strip').first()
 const image=cover.locator('img')
 if(await image.count())await image.evaluate(el=>el.decode())
 else await expect(cover.locator('.school-text')).toHaveText(/\S/)
 }
 await page.goto('/centers')
 const link=page.locator('a[aria-label="Cambridge Learning Center"]')
 if(!await link.count())await page.waitForTimeout(3000)
 if(await link.count())await link.first().click()
 else {await page.goto('/courses?search=Cambridge&city=');await page.locator('article .school').first().click()}
 await expect(page.locator('.branch-line')).toHaveCount(12,{timeout:55000})
 await expect(page.locator('.leaflet-container')).toBeVisible({timeout:15000})
 console.log('Cambridge',await page.locator('.branch-line').count(),await page.locator('.leaflet-container').count())
 await page.goto('/courses?search=Гёте&city=')
 const logo=page.locator('.course .brand-strip img').first()
 await logo.waitFor({timeout:35000})
 await logo.evaluate(img=>img.decode())
 console.log('logo',await logo.evaluate(img=>[img.naturalWidth,img.naturalHeight]))
 }
 expect(errors).toEqual([])
}finally{await b.close()}
