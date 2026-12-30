import './opening.css'
import { Globe, Atom, PencilRuler, GraduationCap } from 'lucide-react'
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
      const book = intro.querySelector('.folio')
      const leaves = intro.querySelectorAll('.turn')
      gsap.timeline({onComplete:close, defaults:{ease:'power2.inOut'}}).timeScale(3.5)
        .fromTo(book,{xPercent:-25,rotationX:24,rotationZ:-12,scale:.68,opacity:0},
          {rotationX:10,rotationZ:-4,scale:1,opacity:1,duration:.72,ease:'power3.out'})
        .to(book,{xPercent:0,rotationZ:0,rotationX:4,duration:1},.7)
        .to(leaves,{rotationY:-180,stagger:.51,duration:.94},.68)
        .set(leaves,{zIndex:i=>i+6,stagger:.51},1.15)
        .from(intro.querySelector('.imprint'),{opacity:0,y:8,duration:.48},3.1)
        .to(book,{scale:5,rotationX:0,xPercent:-125,duration:1,ease:'power3.in'},3.6)
        .to(intro,{opacity:0,duration:.56},4.04)
    })
    const timeout = setTimeout(close, 5000)
    window.addEventListener('keydown', close)
    window.addEventListener('pointerdown', close)
    return () => {
      clearTimeout(timeout)
      media.revert()
      window.removeEventListener('keydown', close)
      window.removeEventListener('pointerdown', close)
    }
  }, [visible])
  return visible ? <div ref={layer} className="opening" aria-hidden="true"><div className="folio">
    <div className="leaf endpaper"><div className="imprint"><SymbolBook/><b>ChooseCourse</b></div></div>
    {[null, PencilRuler, Atom, Globe, GraduationCap].map((Icon,i)=>
      <div key={i} className="leaf turn" style={{zIndex:5-i,'--depth':(5-i)*.8+'px'}}>
        <div className={Icon?'recto':'recto binding'}>
          {Icon ? <><Icon strokeWidth={1.2}/><i/><small>0{i}</small></> : <><SymbolBook/><b>ChooseCourse</b></>}
        </div>
        <div className="verso"><i/><i/></div>
      </div>)}
  </div></div> : null
}
