// Read only the public home pages cited in the catalog. No accounts or cookies.
import { readFile, writeFile } from 'node:fs/promises'
import Papa from 'papaparse'
const rows = Papa.parse(await readFile('RESEARCH_CENTERS.csv','utf8'),{header:true,skipEmptyLines:true}).data
const sites = rows.filter(r => r.source.startsWith('https://') && !/akadem\.uz|api-portal|goethe\.de|t\.me/.test(r.source))
const results = []
async function lookup({name,source}) {
  const home = new URL(source).origin
  try {
    const response=await fetch(home,{signal:AbortSignal.timeout(16000)})
    if(!response.ok || !response.headers.get('content-type')?.includes('text/html'))throw Error(String(response.status))
    const body=await response.text()
    const urls=[...body.matchAll(/<(?:img|link|meta|source)\b[^>]+>/gi)].flatMap(([tag])=>{
      if(!/logo|brand|apple-touch|icon|og:image/i.test(tag))return []
      const url=tag.match(/\b(?:data-original|data-src|src|href|content)=["']([^"']+)["']/i)?.[1]
      if(!url||url.startsWith('data:')||url.length>500)return []
      const full = new URL(url.replaceAll('&amp;','&'),response.url)
      return full.protocol==='https:'?[full.href]:[]
    })
    results.push({name,home,urls:[...new Set(urls)].slice(0,18)})
  }catch(e){results.push({name,home,error:e.name})}
}
let index=0
await Promise.all(Array.from({length:6},async()=>{while(index<sites.length)await lookup(sites[index++])}))
await writeFile('brand-sources.local',JSON.stringify(results.sort((a,b)=>a.name.localeCompare(b.name))))
console.log({checked:results.length,withCandidates:results.filter(r=>r.urls?.length).length})
