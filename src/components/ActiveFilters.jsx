import {AnimatePresence,m} from 'motion/react'
import {grouped} from '../lib/money'
import { tr } from '../i18n.js'
import { ages, formats } from '../lib/catalog'

export default function ActiveFilters({ data, filters, remove }) {
  const { min, max, age, rating, format, radius, category, district, search } = filters
  const labels = {
    duration:filters.duration,
    trial:filters.trial && tr('Пробный урок'),
    region:filters.region,
    city: data?.cities.length>1 && filters.city,
    search,
    min: min && tr('От ') + grouped(min)+' '+tr('сум'),
    max: max && tr('До ') + grouped(max)+' '+tr('сум'),
    format: formats[format],
    age: ages[age],
    radius: radius && tr('До ') + radius + tr(' км'),
    rating: rating && '★ ' + rating + '+',
    category: data?.tree.get(Number(category))?.at(-1).name,
    district: data?.districts.find((d) => String(d.id) === district)?.name,
  }
  return (
    <div className="chosen-filters flex flex-wrap gap-2">
      <AnimatePresence initial={false}>{Object.entries(labels).map(
        ([key, text]) =>
          text && (
            <m.button layout="position" initial={{opacity:0,scale:.96}} animate={{opacity:1,scale:1}} exit={{opacity:0,scale:.95}} transition={{duration:.14}}
              className="mb-3 max-w-full px-3 py-1 text-sm wrap-anywhere"
              key={key}
              onClick={() => remove(key)}
              aria-label={tr('Убрать ') + text}
            >
              {text} ×
            </m.button>
          ),
      )}</AnimatePresence>
    </div>
  )
}
