import {normalize} from './catalog.js'
export const comparisonKey = /^(?:(?:center|branch):)?[\w-]+$/
export function optionsFor(items){
  const options=new Map()
  for(const c of items){
    options.set(c.id,{...c,type:'course',key:c.id})
    const key='center:'+c.center_id
    if(!options.has(key)) options.set(key,{key,type:'center',center:c.center,center_id:c.center_id,centers:c.centers,summary:c.summary,branches:c.centers?.branches||[],courses:[]})
    options.get(key).courses.push(c)
    for(const b of c.centers?.branches||[]){
      const key='branch:'+b.id
      if(!options.has(key))options.set(key,{key,type:'branch',center:c.center,center_id:c.center_id,centers:c.centers,summary:c.summary,branches:[b],courses:[]})
      if(c.branch_id===b.id||c.sites?.some(s=>s.id===b.id))options.get(key).courses.push(c)
    }
  }
  return options
}
export const hasTopic=(c,goal)=>{
 const parts=normalize(goal).split(/\s+/).filter(w=>w&&!['язык','языка','по','курс','курсы','tili','courses','language'].includes(w))
 const haystack=normalize([c.title,c.originalTitle,c.program,...(c.path||[]).flatMap(x=>[x.name,x.originalName,x.translations?.en?.name,x.translations?.uz?.name])].join(' '))
 return !!parts.length&&parts.every(w=>w.length<=2?haystack.split(/[^\p{L}0-9+#]+/u).includes(w):haystack.includes(w.replace(/(ий|ый|ого|ому|ая|ую)$/u,'')))
}
export function resolveOption(row,goal='',origin,distance){
  if(!row)return null
  const matches=row.courses?.filter(c=>!goal||hasTopic(c,goal))
  const single=matches?.length===1?matches[0]:null
  const available=single&&row.type==='center'?single.branches:row.branches
  const branches=available.map(b=>({...b,distance:distance(origin,b)})).sort((a,b)=>(a.distance??Infinity)-(b.distance??Infinity))
  const common={}
  if(matches?.length>1){
    for(const field of ['payment_period','price_currency','duration_text','age_group','schedule','trial','certificate','teachers','format','level']){
      if(matches.every(c=>c[field]!=null && c[field]===matches[0][field]))common[field]=matches[0][field]
    }
    if(common.payment_period&&common.price_currency&&matches.every(c=>c.price_min!=null&&c.price_max!=null)){
      common.price_min=Math.min(...matches.map(c=>c.price_min))
      common.price_max=Math.max(...matches.map(c=>c.price_max))
      if(matches.every(c=>c.price_source && c.price_source===matches[0].price_source && c.price_checked_at && c.price_status==='confirmed')){
        common.price_source=matches[0].price_source
        common.price_checked_at=matches.map(c=>c.price_checked_at).sort()[0]
        common.price_status='confirmed'
      }
    }
  }
  return {...common,...single,...row,branches,best:branches[0],programs:row.courses?[...new Set((matches?.length?matches:row.courses).map(c=>c.title))]:undefined,matching:matches?.length}
}
import {provenRating} from './directory.js'
export {provenRating}
export function comparable(rows){
 return rows.length>1&&rows.every(c=>c.price_min!=null&&c.price_currency&&c.payment_period&&c.price_currency===rows[0].price_currency&&c.payment_period===rows[0].payment_period)
}
export function budgetStatus(c,p){
 if(!p.max||!c.payment_period||c.payment_period!==(p.period||'month')||c.price_currency!=='UZS')return null
 if(c.price_min!=null&&c.price_min>+p.max)return false
 if(c.price_max!=null&&c.price_max<=+p.max)return true
 return null
}
export function matchScore(c,p){
 const facts=[]
 function add(key,weight,value){
   facts.push({key,weight,value:value==null?null:Number(value)})
 }
 const target=p.subject||p.search
 if(target||p.category)add('topic',32,c.courses?.length?c.matching>0:c.title?(p.category?!!c.path?.some(x=>String(x.id)===String(p.category)):hasTopic(c,target)):null)
 if(p.max)add('budget',22,budgetStatus(c,p))
 if(p.near||p.radius)add('distance',14,c.best?.distance==null?null:Math.max(0,1-c.best.distance/((+p.radius||10)*1000)))
 if(p.age)add('age',8,c.age_group?c.age_group===p.age||c.age_group==='all':null)
 if(p.format)add('format',8,c.format?c.format===p.format:null)
 if(p.schedule)add('schedule',10,c.schedule?/вечер|evening|kechqurun|\b(?:18|19|20|21|22):/i.test(c.schedule):null)
 if(p.level)add('level',8,c.level||c.description?/начина|с нуля|beginner|boshlang/i.test([c.level,c.title,c.description].join(' ')):null)
 if(p.goal==='exam')add('goal',10,c.title?/экзамен|exam|imtihon|ielts|toefl|sat\b/i.test([c.title,c.program].join(' ')):null)
 const personal=facts.filter(f=>f.value!=null)
 const rating=c.summary?.review_count>0?c.summary.center_rating:provenRating(c.best)
 add('rating',5,rating==null?null:Number(rating)/5)
 add('source',4,c.price_source&&c.price_checked_at&&c.price_status==='confirmed'?1:c.centers?.verification==='verified'&&c.centers?.verified_on&&c.program_source?0.75:c.centers?.verification==='verified'?0.5:null)
 const known=facts.filter(f=>f.value!=null)
 const weight=rows=>rows.reduce((s,f)=>s+f.weight,0)
 const coverage=weight(known)/weight(facts)
 // A price range crossing the ceiling or a different payment period cannot prove affordability.
 const unknownBudget=facts.some(f=>f.key==='budget'&&f.value==null)
 const score=!unknownBudget&&personal.length&&known.length>=2&&coverage>=0.5?Math.round(100*known.reduce((s,f)=>s+f.weight*f.value,0)/weight(known)):null
 return {score,limited:unknownBudget||coverage<0.8||personal.length<2,facts}
}
export function awards(rows){
 const best=(get,low=false)=>{
  const values=rows.map(get)
  if(values.length<2||!values.every(Number.isFinite)||new Set(values).size===1)return []
  const v=(low?Math.min:Math.max)(...values)
  return rows.flatMap((c,i)=>values[i]===v?[c.key]:[])
 }
 const priced=comparable(rows)&&rows.every(c=>c.price_min===c.price_max&&c.price_status==='confirmed'&&c.price_checked_at&&c.price_source)
 const source=rows[0]?.best?.rating_source
 return {
   price:priced?best(c=>c.price_min,true):[],
   distance:best(c=>c.best?.distance,true),
   rating:best(c=>source===c.best?.rating_source?provenRating(c.best):null),
   reviews:best(c=>c.summary?.review_count>0?c.summary.center_rating:null),
   match:best(c=>c.match?.limited?null:c.match?.score),
   value:priced?best(c=>c.price_min>0&&c.match?.facts.some(f=>f.key==='topic'&&f.value===1)&&!c.match.limited&&c.match.score!=null?c.match.score/c.price_min:null):[]
 }
}
