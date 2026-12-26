import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { flushSync } from 'react-dom'
import { useQueryClient } from '@tanstack/react-query'
import { identity } from '../lib/brand'
import { catalogClient } from '../lib/supabase'
import { readAll, centerFields } from '../api/courses'
import { localized } from '../i18n'

export function BrandImage({center,full=false}) {
  const primary = identity(center)
  const local = center?.logo ? identity({...center,logo:null}) : primary
  const [failed, fail] = useState([])
  const {logo,dark} = [primary,local].find(asset=>asset.logo && !failed.includes(asset.logo)) || {}
  if (!logo) return full && center ? <span className="school-text">{localized(center).name}</span> : null
  return <img src={logo} alt="" data-inverse={!!dark} loading={full?'eager':'lazy'} decoding="async" onError={()=>fail(previous=>[...previous,logo])}/>
}

export function BrandLink({to, ...props}) {
  const navigate = useNavigate()
  const client = useQueryClient()
  function prepare(){
    if (!to.startsWith('/centers/')) return
    import('../pages/Public').catch(()=>{})
    client.prefetchQuery({ queryKey:['public-centers'], queryFn:({signal})=>readAll(catalogClient,'centers',centerFields,signal) })
  }
  function visit(e) {
    if (!document.startViewTransition || e.button || e.metaKey || e.ctrlKey || e.shiftKey ||
      e.altKey || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    e.preventDefault()
    const link = e.currentTarget
    const origin = link.closest('.school-card,.course,.featured-school')?.querySelector('.brand-cover,.brand-strip') || link
    if (!to.startsWith('/centers/')) return navigate(to)
    const previous = document.querySelector('.brand-banner')
    if (previous) previous.style.viewTransitionName='none'
    origin.style.viewTransitionName = 'school'
    const transition = document.startViewTransition(()=>{
      origin.style.removeProperty('view-transition-name')
      previous?.style.removeProperty('view-transition-name')
      flushSync(()=>navigate(to))
    })
    transition.ready.catch(()=>{
      origin.style.removeProperty('view-transition-name')
      previous?.style.removeProperty('view-transition-name')
    })
  }
  return <Link {...props} to={to} onPointerDown={prepare} onPointerEnter={prepare} onFocus={prepare} onClick={visit}/>
}
