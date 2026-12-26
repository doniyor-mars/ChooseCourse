import {provenRating} from './directory.js'
import { tr } from '../i18n.js'
import regions from './regions.json' with {type:'json'}
export { regions }
export const districtOf=city=>regions.find(r=>r.settlements?.[city])?.settlements?.[city]
export const regionOf=city=>regions.find(r=>r.cities.includes(city)||r.districts.includes(city)||Object.hasOwn(r.settlements||{},city))?.name
import { distance } from './geo.js'

export const defaults = {
  region: '',
  radius: '',
  city: '',
  search: '',
  district: '',
  category: '',
  min: '',
  max: '',
  format: '',
  age: '',
  sort: 'rating',
  rating: '',
  duration: '',
  trial: '',
}

export const ages = {
  children: tr('Дети'),
  teens: tr('Подростки'),
  adults: tr('Взрослые'),
  all: tr('Для всех возрастов'),
}
export const formats = { online: tr('Онлайн'), offline: tr('Офлайн'), hybrid: tr('Смешанный') }

export const normalize = (text) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replaceAll('ё', 'е')
    .replace(/[’‘ʻʼ]/g, "'")
const equivalents = [
  ['итальянск','italian','italyan'],['арабск','arabic','arab'],['футбол','football','futbol'],['самарканд','samarkand','samarqand'],['наманган','namangan'],
  ['английск', 'english', 'ingliz', 'инглиз','англ'],
  ['языки','languages','tillar'],
  ['айти','it'],
  ['подготовка к университету','для поступления','абитуриент','university','universitet'],
  ['шайхантахур','shayxontohur'],
  ['яккасарай','yakkasaroy'],
  ['мирабад','mirobod'],
  ['мирзо-улугбек','mirzo-ulugbek'],
  ['учтепа','uchtepa'],
  ['сергели','sergeli'],
  ['яшнабад','yashnobod'],
  ['алмазар','olmazor'],
  ['программирован', 'dasturlash', 'programming', 'frontend', 'backend', 'python'],
  ['математик', 'math', 'matematika'],
  ['физик', 'physics', 'fizika'],
  ['китайск', 'chinese', 'xitoy'],
  ['корейск', 'korean', 'koreys'],
  ['русск', 'russian', 'rus'],
  ['дизайн', 'design', 'dizayn'],
  ['чиланзар', 'chilonzor', 'chilanzar'],
  ['юнусабад', 'yunusobod'],
  ['ташкент', 'toshkent', 'tashkent'],
  ['маркетинг', 'marketing'],
  ['детск', 'kids', 'children', 'bolalar'],
  ['автошкол', 'driving', 'avtomaktab'],
  ['питон', 'python'],
  ['фронтенд', 'frontend'],
  ['бэкенд', 'backend'],
]
function matches(text, word) {
  if (word === 'it' || word === 'rus') return text.split(/[^\p{L}0-9]+/u).includes(word)
  return text.includes(word)
}
function variants(word) {
  const group = equivalents.find(
    (g) => g.some((x) => x.length<=3 ? word===x : word.startsWith(x)) && !(g[0] === 'программирован' && g.slice(3).includes(word)),
  )
  return group || [word]
}
const byName = (a, b) => a.name.localeCompare(b.name, 'ru')

export function categoryTree(categories) {
  const children = new Map()
  const ids = new Set(categories.map((item) => item.id))
  for (const item of categories) {
    const parent = ids.has(item.parent_id) ? item.parent_id : null
    if (!children.has(parent)) children.set(parent, [])
    children.get(parent).push(item)
  }
  const tree = new Map()
  function visit(item, path) {
    if (tree.has(item.id)) return
    const chain = [...path, item]
    tree.set(item.id, chain)
    children
      .get(item.id)
      ?.sort(byName)
      .forEach((child) => visit(child, chain))
  }
  children
    .get(null)
    ?.sort(byName)
    .forEach((root) => visit(root, []))
  // Сохраняем доступ к категориям даже при цикле в данных.
  categories.forEach((item) => visit(item, []))
  return tree
}

export function prepareCatalog({ courses, categories, districts, summaryError }) {
  const tree = categoryTree(categories)
  const areas = new Map(districts.map((area) => [area.id, area.name]))
  const items = courses.map((course) => {
    const center = course.centers?.name
    const path = tree.get(course.category_id) ?? []
    const all = (course.centers?.branches ?? []).map((b) => ({ ...b, district: areas.get(b.district_id) }))
    const branches =
      course.format === 'online'
        ? []
        : all.filter((b) => course.branch_id ? b.id===course.branch_id : !course.sites || course.sites.some(s=>s.id===b.id))

    return {
      ...course,
      centers: course.centers && { ...course.centers, branches: all },
      center,
      branches,
      path,
    }
  })
  const cities = new Set(['Ташкент', ...districts.map((d) => d.city)])
  items.forEach((c) => c.branches.forEach((b) => cities.add(b.city)))
  return { items, tree, summaryError, cities: [...cities].filter(Boolean).sort(), districts: [...districts].sort(byName) }
}

function matchesPrice(course, { min, max }) {
  if (min === '' && max === '') return true
  if (course.price_currency !== 'UZS') return false
  if (course.price_min == null && course.price_max == null) return false
  return (
    (max === '' || course.price_min == null || course.price_min <= Number(max)) &&
    (min === '' || course.price_max == null || course.price_max >= Number(min))
  )
}

export function findCourses(items, filters, origin) {
  const { district, category, format, age, search, sort } = filters
  const phrase = normalize(search).replace(/(ingliz|rus|xitoy|koreys|arab|italyan)\s+tili\b/g, '$1').replace(/(английский|русский|китайский|корейский) язык(?= |$)/g,'$1').replace(/\b(front|back)[ -]end\b/g,'$1end')
  const words = phrase.split(/\s+/).filter(w=>!['на','в','языку','язык','языка','tili','курсы','курсов','секции','секция','секцию'].includes(w)).map(variants)
  const results = []
  for (const item of items) {
    if (category && !item.path.some((node) => String(node.id) === category)) continue
    if (!matchesPrice(item, filters)) continue
    if (filters.duration && item.duration_text?.trim() !== filters.duration) continue
    if (filters.trial && item.trial !== true) continue
    if (format && item.format !== format) continue
    if (age && age !== item.age_group && item.age_group !== 'all') continue

    const area=item.centers?.area
    const regional=area&&(!filters.region||area.region===filters.region)&&(!filters.city||area.locality===filters.city)
    const review = item.summary?.review_count>0?item.summary.center_rating:null
    let branches = item.branches
      .filter(
        (b) =>
          (!filters.region||regionOf(b.city)===filters.region) && (!filters.city || b.city === filters.city || districtOf(b.city)===filters.city) &&
          (!district || String(b.district_id) === district) &&
          (!filters.rating || (review ?? provenRating(b)) >= Number(filters.rating)),
      )
      .map((b) => ({ ...b, distance: item.format === 'online' ? null : distance(origin, b) }))
      .filter((b) => !filters.radius || (b.distance != null && b.distance <= filters.radius * 1000))
    if (
      (district || (filters.rating && !(item.format==='online' && review>=Number(filters.rating))) || filters.radius || ((filters.city||filters.region) && !regional && item.format !== 'online')) &&
      !branches.length
    )
      continue
    const text = normalize(
      [
        area?.locality,area?.region,item.title, item.originalTitle,item.originalDescription,item.originalProgram,
        item.center,item.centers?.originalName,...Object.values(item.centers?.translations || {}).map(v=>v?.name),
        item.description,
        item.program,
        item.teaching_language,
        ...Object.values(item.translations || {}).flatMap((x) => Object.values(x || {})),
        ...item.path.flatMap((c) => [c.name, c.originalName, ...Object.values(c.translations || {}).map((v) => v?.name)]),
        ...branches.flatMap((b) => [b.address, b.district, b.city]),
      ].join(' '),
    )
    if (!words.every((group) => group.some((word) => matches(text, word)))) continue
    const matchingBranch = (b) =>
      words.some((g) => g.some((w) => matches(normalize([b.district, b.address].join(' ')), w)))
    const districtGroups=words.filter(g=>g.some(w=>branches.some(b=>b.district&&matches(normalize(b.district),w))))
    if(districtGroups.length)branches=branches.filter(b=>districtGroups.every(g=>g.some(w=>matches(normalize(b.district||''),w))))
    if(districtGroups.length&&!branches.length)continue
    const title = normalize(item.title || '')
    const score = !phrase
      ? 0
      : title === phrase
        ? 5
        : title.includes(phrase)
          ? 4
          : words.every((g) => g.some((w) => matches(title, w)))
            ? 3
            : text.includes(phrase)
              ? 2
              : 1

    branches.sort((a, b) =>
      sort === 'relevance' && phrase && matchingBranch(a) !== matchingBranch(b)
        ? Number(matchingBranch(b)) - Number(matchingBranch(a))
        : sort === 'near'
          ? (a.distance ?? Infinity) - (b.distance ?? Infinity)
          : (provenRating(b) ?? -1) - (provenRating(a) ?? -1),
    )
    const best = branches[0]
    results.push({ ...item, branches, best, score })
  }

  const value =
    sort === 'near'
      ? (item) => item.best?.distance
      : sort === 'rating' || sort === 'relevance'
        ? (item) => item.summary?.center_rating ?? provenRating(item.best)
        : (item) => (item.price_currency === 'UZS' ? (item.price_min ?? item.price_max) : null)
  return results.sort((a, b) => {
    if (sort === 'relevance' && a.score !== b.score) return b.score - a.score
    const x = value(a)
    const y = value(b)
    if (x == null || y == null) return Number(x == null) - Number(y == null)
    return sort === 'cheap' || sort === 'near' ? x - y : y - x
  })
}
