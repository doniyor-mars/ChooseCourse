import { useLayoutEffect, useRef } from 'react'
import { gsap } from 'gsap'

export default function Academy() {
  const art = useRef(null)
  useLayoutEffect(() => {
    const media = gsap.matchMedia()
    const node = art.current
    const hero = node.parentElement
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from(node, { y: 24, rotation: 7, opacity: 0, duration: 0.58, ease: 'power3.out' })
    })
    media.add('(hover:hover) and (prefers-reduced-motion: no-preference)', () => {
      const face = node.querySelector('.face')
      const x = gsap.quickTo(face, 'x', { duration: 0.32, ease: 'power2.out' })
      const y = gsap.quickTo(face, 'y', { duration: 0.32, ease: 'power2.out' })
      const track = (e) => {
        const rect = node.getBoundingClientRect()
        x(gsap.utils.clamp(-16, 16, (e.clientX - rect.left - rect.width / 2) * 0.08))
        y(gsap.utils.clamp(-10, 10, (e.clientY - rect.top - rect.height / 2) * 0.06))
      }
      const reset = () => {
        x(0)
        y(0)
      }
      hero.addEventListener('pointermove', track)
      hero.addEventListener('pointerleave', reset)
      return () => {
        hero.removeEventListener('pointermove', track)
        hero.removeEventListener('pointerleave', reset)
      }
    })
    return () => media.revert()
  }, [])
  return (
    <svg ref={art} viewBox="0 0 500 420" className="academy" aria-hidden="true">
      <defs>
        <radialGradient id="cc-ice" cx=".38" cy=".32" r=".7">
          <stop stopColor="#fff" />
          <stop offset=".32" stopColor="#c8eeff" />
          <stop offset=".64" stopColor="#76bdff" />
          <stop offset=".85" stopColor="#2362ff" />
          <stop offset=".94" stopColor="#5682ff" />
          <stop offset="1" stopColor="#c6fdff" />
        </radialGradient>
        <linearGradient id="cc-velvet">
          <stop stopColor="#87cfff" />
          <stop offset=".1" stopColor="#2855ed" />
          <stop offset=".25" stopColor="#1936ae" />
          <stop offset=".72" stopColor="#040b32" />
          <stop offset=".91" stopColor="#102984" />
          <stop offset="1" stopColor="#69aaff" />
        </linearGradient>
        <linearGradient id="cc-blue" x2=".85" y2=".8">
          <stop stopColor="#d5faff" />
          <stop offset=".23" stopColor="#5186ff" />
          <stop offset=".53" stopColor="#1644ed" />
          <stop offset=".87" stopColor="#061259" />
          <stop offset="1" stopColor="#539dff" />
        </linearGradient>
        <linearGradient id="cc-gold">
          <stop stopColor="#d5780b" />
          <stop offset=".34" stopColor="#fffccd" />
          <stop offset=".55" stopColor="#ffca44" />
          <stop offset="1" stopColor="#ee8136" />
        </linearGradient>
        <radialGradient id="cc-eye" cx=".4" cy=".3" r=".75">
          <stop stopColor="#173b96" />
          <stop offset=".75" stopColor="#01092b" />
          <stop offset="1" stopColor="#2451bd" />
        </radialGradient>
        <filter id="cc-blur" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="12" />
        </filter>
      </defs>
      <ellipse cx="248" cy="389" rx="93" ry="8" fill="#569eff" filter="url(#cc-blur)" />
      <g transform="rotate(-9 250 210)">
        <ellipse cx="241" cy="234" rx="133" ry="126" fill="url(#cc-ice)" stroke="#bfe9ff" strokeWidth="2" />
        <path
          d="M131 174Q252 105 348 181"
          fill="none"
          stroke="#071668"
          opacity=".68"
          strokeWidth="45"
          filter="url(#cc-blur)"
        />
        <g className="face">
          {[172, 254].map((x) => (
            <g key={x} transform={'translate(' + x + ' 230)'}>
              <ellipse rx="19" ry="34" fill="url(#cc-eye)" stroke="#f2ffff" strokeWidth="2" />
              <ellipse cx="-6" cy="-15" rx="6" ry="9" fill="white" />
              <circle cx="6" cy="10" r="3" fill="#65ddff" />
            </g>
          ))}
          <path d="M199 275q12 17 27 0" stroke="#071955" fill="none" strokeWidth="5" strokeLinecap="round" />
        </g>
        <path
          d="M112 105L119 188Q223 124 363 194L376 108"
          fill="url(#cc-velvet)"
          stroke="#76afff"
          strokeWidth="2"
        />
        <path
          d="M38 84Q29 90 38 101L222 155Q233 158 243 155L461 102Q471 94 461 86Z"
          fill="url(#cc-velvet)"
          stroke="#588eff"
          strokeWidth="2"
        />
        <path
          d="M36 85L246 19Q253 17 264 21L462 85Q472 89 459 93L240 144Q232 147 222 144L36 92Q29 89 36 85Z"
          fill="url(#cc-blue)"
          stroke="#a1d6ff"
          strokeWidth="2"
        />
        <path
          d="M247 81L391 109Q409 113 408 131L407 211"
          stroke="url(#cc-gold)"
          strokeWidth="7"
          fill="none"
        />
        <ellipse cx="247" cy="80" rx="17" ry="8" fill="url(#cc-velvet)" stroke="#84cdff" />
        <g transform="rotate(9 407 210)" fill="url(#cc-gold)">
          <circle cx="407" cy="212" r="11" />
          <path d="M401 220Q390 243 393 287Q407 292 422 287Q425 242 413 220Z" />
        </g>
      </g>
    </svg>
  )
}
