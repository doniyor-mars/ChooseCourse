import { useLayoutEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'

export function SymbolBook() {
  return <svg className="symbol" aria-hidden="true" viewBox="0 0 40 40" fill="none">
    <path d="M2 10 18 15V35L2 29Z" fill="currentColor"/>
    <path d="M21 15 38 5 35 26 21 35Z" fill="currentColor"/>
    <path d="M7 4 20 9 31 3 19 13 7 9Z" fill="currentColor" opacity=".6"/>
  </svg>
}

function firstVisit() {
  try {
    return location.pathname === '/' && !location.search && !location.hash && !sessionStorage.getItem('cc-opening-v2')
      && !matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch { return false }
}
export function Opening() {
  const [visible, show] = useState(firstVisit)
  const layer = useRef(null)
  useLayoutEffect(() => {
    if (!visible) return
    const intro = layer.current
    const close = () => show(false)
    try { sessionStorage.setItem('cc-opening-v2','1'); localStorage.setItem('cc-opened', '1') } catch { /* storage disabled */ }
    const media = gsap.matchMedia()
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const logo = intro.querySelector('.symbol')
      const destination = document.querySelector('.brand .symbol')?.getBoundingClientRect()
      const start = logo.getBoundingClientRect()
      gsap.timeline({ onComplete: close, defaults: { ease: 'power3.out' } })
        .fromTo(intro.querySelector('.light'),{scale:.3,opacity:0},{scale:1,opacity:1,duration:.52},0)
        .from(logo.querySelectorAll('path'), {y: 9, rotation: -12, transformOrigin:'center bottom', autoAlpha:0, duration:.32, stagger:.06},0)
        .from(intro.querySelector('b'), { x: -12, autoAlpha: 0, duration: .25 }, .15)
        .to(intro.querySelector('b'), {autoAlpha:0, duration:.18}, .48)
        .to(logo, { x:(destination?.x ?? start.x)-start.x, y:(destination?.y ?? start.y)-start.y,
          scale:(destination?.width || 38)/start.width, transformOrigin:'left top', ease:'power3.inOut', duration:.45 }, .48)
        .to(intro, {autoAlpha:0,duration:.25},.74)
    })
    const timeout = setTimeout(close, 1300)
    window.addEventListener('keydown', close)
    window.addEventListener('pointerdown', close)
    return () => {
      clearTimeout(timeout)
      media.revert()
      window.removeEventListener('keydown', close)
      window.removeEventListener('pointerdown', close)
    }
  }, [visible])
  return visible ? <div ref={layer} className="opening" aria-hidden="true"><i className="light"/><SymbolBook/><b>ChooseCourse</b></div> : null
}
