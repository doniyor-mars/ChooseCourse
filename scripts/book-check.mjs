import {chromium} from '@playwright/test'
import {preview} from 'vite'
import config from '../playwright.config.mjs'
const server=await preview({preview:{host:'127.0.0.1',port:4185,strictPort:true}})
const browser=await chromium.launch(config.use.launchOptions)
try{
 const page=await browser.newPage({viewport:{width:390,height:720},locale:'ru-RU'})
 page.on('pageerror',err=>console.error(err.message))
 await page.addInitScript(()=>{
   new MutationObserver(()=>{
     if(document.querySelector('.opening'))window.started??=performance.now()
     else if(window.started) window.elapsed??=performance.now()-window.started
   }).observe(document,{childList:true,subtree:true})
 })
 await page.goto('http://127.0.0.1:4185/',{waitUntil:'domcontentloaded'})
 await page.locator('.opening').waitFor()
 for(const ms of [650,2100,3650]){
   await page.waitForTimeout(Math.max(0,ms-await page.evaluate(()=>performance.now()-window.started)))
   await page.screenshot({path:'screenshots/prism/book-'+ms+'.jpg'})
 }
 await page.locator('.opening').waitFor({state:'detached'})
 console.log('intro ms',await page.evaluate(()=>window.elapsed))
 await page.goto('http://127.0.0.1:4185/centers?view=schools')
 await page.locator('.registry article').first().waitFor()
 await page.screenshot({path:'screenshots/prism/registry.jpg'})
}finally{
 await browser.close()
 server.httpServer.close()
}
