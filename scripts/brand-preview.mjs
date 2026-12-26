import { readFile, writeFile } from 'node:fs/promises'
import {chromium} from '@playwright/test'
import config from '../playwright.config.mjs'
const sites = JSON.parse(await readFile('brand-sources.local'))
const pick=[0,8,4,0,6,0,8,null,1,5,4,8,4,4,1,0,6,0,0,3,6,1,null,4,4,7,null,null,null,5,0,null,8,null,null,0,null,8,1,5,null,0,null,2,0,null,0,0,0,8,1,5,null,null,7,2,4,6,6,3,0,null,6,1,9,4,0,5,null,0,6,null,1,5,4,8,null,1]
const logos=[]
let index=0
async function get(i) {
  if(pick[i]==null)return
  const {urls,home,name}=sites[i]
  const src=urls[pick[i]]
  try{
    const response=await fetch(src,{signal:AbortSignal.timeout(20000)})
    const mime=response.headers.get('content-type')?.split(';')[0]
    if(!response.ok||!/^image\/(png|jpeg|svg\+xml|webp|avif|x-icon|vnd.microsoft.icon)$/.test(mime))throw Error('format')
    const bytes=await response.arrayBuffer()
    if(bytes.byteLength>4000000)throw Error('size')
    logos.push({name,home,src,i,mime,url:'data:'+mime+';base64,'+Buffer.from(bytes).toString('base64')})
  }catch(e){console.log(i,e.name)}
}
await Promise.all(Array.from({length:6},async()=>{while(index<pick.length)await get(index++)}))
logos.sort((a,b)=>a.i-b.i)
await writeFile('brand-images.local',JSON.stringify(logos))
const b=await chromium.launch(config.use.launchOptions)
try{
 const p=await b.newPage({viewport:{width:1050,height:800}})
 await p.setContent('<style>body{display:grid;grid-template-columns:repeat(6,1fr);background:#bbb;font:13px Arial}img{display:block;width:158px;height:74px;object-fit:contain;background:linear-gradient(105deg,#eee 50%,#777 50%)}div{padding:5px}</style>')
 await p.evaluate(async logos=>Promise.all(logos.map(async l=>{
 const div=document.createElement('div'),img=new Image()
 document.body.append(div)
 img.src=l.url
 div.append(img)
 await img.decode().catch(()=>{})
 div.append(l.i+' '+img.naturalWidth+'×'+img.naturalHeight)
 })),logos)
 await p.screenshot({path:'screenshots/brand-review.png',fullPage:true})
}finally{await b.close()}
