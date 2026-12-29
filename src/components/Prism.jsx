import {useLayoutEffect,useRef} from 'react'
import {gsap} from 'gsap'

// A fan of refractive leaves around the book's spine.
export default function Prism(){
 const art=useRef(null)
 useLayoutEffect(()=>{
   const mm=gsap.matchMedia()
   mm.add('(prefers-reduced-motion: no-preference)',()=>{
     gsap.from(art.current.querySelectorAll('use'),{
       svgOrigin:'296 278',rotation:-14,opacity:0,duration:.58,stagger:.018,ease:'power3.out'
     })
   })
   return ()=>mm.revert()
 },[])
 return <svg className="prism" ref={art} viewBox="0 0 600 370" aria-hidden="true">
   <defs>
     <linearGradient id="leaf" x1="0" y1="0" x2="1" y2="1">
       <stop stopColor="#c7fcff"/><stop offset=".18" stopColor="#5aa5ff" stopOpacity=".82"/>
       <stop offset=".45" stopColor="#1844f0" stopOpacity=".43"/><stop offset=".73" stopColor="#838aff" stopOpacity=".25"/>
       <stop offset=".97" stopColor="#cfdfff"/><stop offset="1" stopColor="#778aff"/>
     </linearGradient>
     <linearGradient id="rim"><stop stopColor="white"/><stop offset=".47" stopColor="#97cfff"/><stop offset="1" stopColor="#efffff"/></linearGradient>
     <path id="page" d="M296 278 Q285 202 240 145 L303 17 Q307 9 314 16 Q377 68 391 149 Z" fill="url(#leaf)" stroke="url(#rim)" strokeWidth="1.4"/>
   </defs>
   <g transform="matrix(1 .09 -.12 .95 34 -12)">
   {Array.from({length:17},(_,i)=><use key={i} href="#page" transform={'rotate('+((i-8)*10)+' 296 278)'}/>)}
   </g>
 </svg>
}
