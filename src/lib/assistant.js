import { defaults, findCourses,regions } from './catalog.js'
const simplify = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\d]+/gu, ' ')
    .trim()
function contains(s, x) {
  const key = simplify(x)
  if (!key) return false
  if (key.length < 4) return simplify(s).split(' ').includes(key)
  return simplify(s).includes(/[аяыий]$/.test(key) ? key.slice(0, -1) : key)
}
export function extract(text, catalog) {
  const s = text.toLowerCase()
  const amount = s.replace(/[\u00a0\u202f]/g,' ').match(
    /(\d[\d ]*(?:[.,]\d+)?)\s*(тыс|млн|миллион|ming|million|thousand|k\b|сум|uzs|so.m)/,
  )
  const ceiling = amount
    ? Number(amount[1].replaceAll(' ', '').replace(',', '.')) *
      (/млн|миллион|million/.test(amount[2]) ? 1e6 : /тыс|ming|thousand|k/.test(amount[2]) ? 1000 : 1)
    : /миллион/.test(s)
      ? 1e6
      : undefined
  const years = Number(s.match(/(\d{1,2})\s*(?:лет|года|yosh|years)/)?.[1])
  const city = [...catalog.cities,...regions.flatMap(r=>r.cities)].sort((a,b)=>b.length-a.length).find((c) => contains(s, c))||(/samar[kq]and/i.test(s)?'Самарканд':/t[oa]shkent/i.test(s)?'Ташкент':/namangan/i.test(s)?'Наманган':'')
  const districts = catalog.districts.filter(d => (!city || city === d.city) && contains(s,d.name))
  const district = districts.length === 1 ? districts[0] : null
  const aliases=[
    ['it',/(?:^|[^a-z])(?:it|айти)(?:[^a-z]|$)/],['arabic',/арабск|arabic|arab tili/],['italian',/итальянск|italian|italyan/],['football',/футбол|football|futbol/],['auto',/автошкол|driving school|avtomaktab/],['chinese',/китайск|chinese|xitoy/]
  ]
  const alias=aliases.find(([,re])=>re.test(s))?.[0]
  const category = [...catalog.tree].map(([id,path])=>{
    const node=path.at(-1)
    const names=[node.name,node.originalName,...Object.values(node.translations||{}).map(v=>v?.name)]
    const length=Math.max(0,...names.filter(n=>contains(s,n)).map(n=>simplify(n).length))
    return [id,length]
  }).filter(([,length])=>length).sort((a,b)=>b[1]-a[1])[0] || (alias&&[...catalog.tree].find(([,path])=>path.at(-1)?.slug===alias))
  const term = s.match(
    /арабск|arabic|arab tili|итальянск|italian|italyan|футбол|football|futbol|driving|avtomaktab|физик|physics|fizika|питон|фронтенд|dasturlash|matematika|koreys|smm|frontend|backend|python|java\b|ielts|английск|китайск|english|chinese|ingliz|xitoy|математик|дизайн|автошкол|корейск|французск|немецк|испанск|программирован/,
  )?.[0]
  const radius = s.match(/(\d+)\s*(км|km)/)?.[1]
  const lang = s.match(/(?:на |язык обучения )(русск|узбекск|английск)/)?.[1]
  return {
    search: category ? '' : term || '',
    category: category ? String(category[0]) : '',
    district: district ? String(district.id) : '',
    city: city || district?.city || '',
    max: ceiling ? String(ceiling) : '',
    age: years
      ? years < 13
        ? 'children'
        : years < 18
          ? 'teens'
          : 'adults'
      : /подрост|teen|o[‘’'ʻ]smir/.test(s) ? 'teens' : /дет|children|bolalar/.test(s)
        ? 'children'
        : '',
    format: /онлайн|online/.test(s) ? 'online' : /офлайн|offline|очно|очных/.test(s) ? 'offline' : /гибрид|смешанн|hybrid|aralash/.test(s) ? 'hybrid' : '',
    near: /рядом|ближай|near|yaqin/.test(s) || !!radius,
    radius: radius || '',
    level: /с нуля|начина|beginner|boshlang/.test(s) ? 'beginner' : '',
    schedule: /вечер|evening|kechqurun/.test(s) ? 'evening' : '',
    language: lang || '',
    monthly: /месяц|month|oyiga/.test(s),
    compare: /сравн|compare|taqqos/.test(s),
    goal: /экзамен|exam|imtihon/.test(s) ? 'exam' : '',
  }
}
export function recommend(data, params, origin, comparison = [], rank = []) {
  const f = { ...defaults, ...params, sort: params.near && origin ? 'near' : params.search ? 'relevance' : 'rating' }
  const items = data.items.filter((c) => {
    if (params.compare && !comparison.includes(c.id)) return false
    if (params.monthly && params.max && c.payment_period !== 'month') return false
    if (params.language && !contains(c.teaching_language, params.language)) return false
    if (
      params.level &&
      !/начина|начальн|beginner|с нуля|boshlang/i.test([c.level, c.title, c.description].join(' '))
    )
      return false
    if (params.schedule && !/вечер|evening|kechqurun|\b(?:18|19|20|21|22):/i.test(c.schedule)) return false
    if (params.goal && !/ielts|exam|экзамен|imtihon/i.test([c.title, c.description, c.program].join(' ')))
      return false
    return true
  })
  const rows = findCourses(items, f, origin)
  if (rank.length && !params.near) {
    const positions = new Map(rank.map((r, i) => [r.id, i]))
    rows.sort((a, b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity))
  }
  return params.unlimited ? rows : rows.slice(0, 8)
}
