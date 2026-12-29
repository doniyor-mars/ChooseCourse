import {mkdir} from 'node:fs/promises'
import {chromium} from '@playwright/test'
import config from '../playwright.config.mjs'
import {preview} from 'vite'
await mkdir('screenshots/prism',{recursive:true})
const server=await preview({preview:{host:'127.0.0.1',port:4185,strictPort:true}})
const b=await chromium.launch(config.use.launchOptions)
try{
 const issues=[]
 const page=await b.newPage({baseURL:'http://127.0.0.1:4185',locale:'ru-RU'})
 page.on('pageerror',e=>issues.push(e.name))
 page.on('console',e=>{if(e.type()==='error')issues.push('console error')})
 await page.goto('/')
 await page.locator('article.course').first().waitFor({timeout:65000})
 async function shot(name){
 await page.waitForTimeout(400)
 const {width,overflow}=await page.evaluate(()=>({width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth}))
 console.log(name,width,overflow)
 if(overflow>1)issues.push('overflow '+name)
 await page.screenshot({path:'screenshots/prism/'+name+'.jpg',type:'jpeg',quality:84})
 }
 await page.setViewportSize({width:1360,height:900})
 await shot('home')
 await page.locator('.open-filters').click()
 await shot('desktop-filters')
 await page.keyboard.press('Escape')
 await page.locator('.filter-sheet').waitFor({state:'detached'})
 await page.evaluate(()=>window.scrollTo(0,0))
 for(const width of [320,360,375,390,430,768,1024]){
 await page.setViewportSize({width,height:800})
 await shot(width)
 }
 await page.setViewportSize({width:390,height:844})
 await page.locator('.site-head button[aria-label]').click()
 await shot('night')
 await page.locator('.open-filters').click()
 await shot('sheet')
 await page.keyboard.press('Escape')
 for (const path of ['courses','centers','auth','compare','ai']){
 await page.goto('/'+path)
 await page.locator('main').first().waitFor()
 if(path==='centers')await page.locator('.school-card').first().waitFor({timeout:60000})
 if(path==='courses')await page.locator('article.course').first().waitFor({timeout:60000})
 await page.waitForTimeout(600)
 await shot(path)
 if(path==='centers'){
   await page.locator('.center-name').first().click()
   await page.locator('.brand-banner h1').waitFor({timeout:60000})
   await shot('profile')
 }
 if(path==='courses'){
   await page.locator('article.course').first().scrollIntoViewIfNeeded()
   await shot('card')
 }
 }
 if(issues.length)throw Error(issues.join(', '))
}finally{await b.close();await server.close()}
