import {regions,regionOf} from './catalog.js'
import { uzs, grouped } from './money'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { filtersFrom, sensitive } from './history'
import { read, save } from './storage'

export function useFilters(data, preset) {
  const [params, navigate] = useSearchParams()
  const [initial] = useState(() => read('cc-city', 'Ташкент'))
  const [stored]=useState(()=>read('cc-region',''))
  const filters = useMemo(() => {
    const next = filtersFrom({region: params.has('city')||preset?'':stored, city: params.has('region')?'':initial, ...preset, ...Object.fromEntries(params) })
    if(!regions.some(r=>r.name===next.region))next.region=''
    if(next.region&&next.city&&regionOf(next.city)!==next.region)next.city=''
    if (data && next.city && !regionOf(next.city) && !data.cities.includes(next.city)) next.city = 'Ташкент'
    if (
      data &&
      next.district &&
      !data.districts.some((d) => String(d.id) === next.district && (!next.region||regionOf(d.city)===next.region) && (!next.city || d.city === next.city))
    )
      next.district = ''
    if (data && !data.tree.has(Number(next.category))) next.category = ''
    if (next.search && !params.has('sort')) next.sort = 'relevance'
    return next
  }, [params, data, initial, preset,stored])
  useEffect(() => {
    save('cc-city', filters.city)
    save('cc-region',filters.region)
  }, [filters.city,filters.region])
  const editing = useRef(null)
  const [priceError, priceFail] = useState(null)
  function setFilters(values, field = '') {
    const replace = !!field && editing.current === field
    editing.current = field
    priceFail(null)
    setDraft(null)
    const next = Object.entries(values).filter(
      ([k, v]) =>
        k === 'city' || preset?.[k] || (v !== '' && !(k === 'sort' && v === 'rating' && !values.search)),
    )
    if (params.get('place')) next.push(['place', params.get('place')])
    if(params.has('lang')) next.push(['lang', params.get('lang')])
    if(new URLSearchParams(next).toString() !== params.toString()) navigate(next, {replace})
  }
  const [draft, setDraft] = useState(null)
  const text = draft?.params === params ? draft.value : filters.search
  useEffect(() => {
    if (text === filters.search || sensitive(text) || priceError?.params === params) return
    const timer = setTimeout(() => {
      const next = new URLSearchParams(params)
      next.set('city', filters.city)
      if (text.trim()) next.set('search', text.trim().replace(/\s+/g,' '))
      else next.delete('search')
      if (next.toString() !== params.toString()) navigate(next)
    }, 350)
    return () => clearTimeout(timer)
  }, [text, filters, navigate, params, priceError])
  const invalid = priceError?.params === params ? priceError : null
  const change = (name) => ({
    value: name==='search' ? text : invalid?.field === name ? invalid.raw :
      ['min','max'].includes(name) ? grouped(filters[name]) : filters[name],
    onBlur: () => { editing.current = null },
    onChange: (event) => {
      const raw = event.target.value
      if (name === 'search') {
        setDraft({ params, value: raw })
        return
      }
      const isPrice = name === 'min' || name === 'max'
      const value = isPrice ? uzs(raw) : raw
      if (value === null) {
        priceFail({params,field:name,raw})
        return
      }
      const search = sensitive(text) ? '' : text.trim().replace(/\s+/g,' ')
      const sort = !params.has('sort') && search ? 'relevance' : filters.sort
      setFilters({ ...filters, search, sort, [name]: value }, isPrice ? name : '')
    },
  })
  return { filters, setFilters, change, text, invalidPrice: !!invalid }
}
