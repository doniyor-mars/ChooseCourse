// Decorative subject illustrations. These do not represent individual branches.
const skyline={
 arabic:['#fbeedb','#d18c17','#8a4b0c','#fff7d6'],
 english:['#e8effb','#2f5ea8','#1d3557','#fff3d6'],
 russian:['#fdece8','#c43b2b','#7e2017','#fff6e2'],
 chinese:['#fdf1e2','#d96d3c','#93331e','#fff6c5'],
}
function Dome({x,y,s=1,round=false}){
 return <g transform={`translate(${x} ${y}) scale(${s})`}>
  <path d="M-25 0 Q-33 -22 0 -42 Q33 -22 25 0 Z" fill="currentColor"/>
  {round&&<path d="M-20 -3Q-13 -27 6 -31M-8 -1Q-2 -21 18 -22M6 -2Q11 -14 24 -13" stroke="white" strokeWidth="4" opacity=".65" fill="none"/>}
  <path d="M0 -52V-38M-26 0H26" stroke="currentColor" strokeWidth="2"/>
  <path d="M-23 2H23V66H-23Z" fill="currentColor"/>
  {[-14,0,14].map(dx=><path key={dx} d="M-3 20V10Q0 3 3 10V20Z" transform={'translate('+dx+' 0)'} fill="white" opacity=".64"/>)}
 </g>
}
function Spire({x,y}){
 return <g transform={`translate(${x} ${y})`} fill="currentColor">
  <path d="M-6 90 -4 25H-7V21H-4V10L0 -10 4 10V21H7V25H4L6 90Z"/>
  <path d="M-3 18H3M-4 31H4" stroke="white" opacity=".8"/>
 </g>
}
export default function CityPrint({slug}){
 const [sky,mid,deep,sun]=skyline[slug]
 return <svg className="city-print" viewBox="0 0 360 140" preserveAspectRatio="xMidYMax slice">
  <rect width="360" height="140" fill={sky}/>
  <circle cx="163" cy="81" r="59" fill={sun}/>
  <g fill="white" opacity=".8">
   <path d="M-16 64Q8 45 29 53Q54 21 79 52Q95 44 108 57L129 64ZM182 73Q194 62 208 67Q226 46 245 60Q259 54 278 73Z"/>
   <path d="M45 28H118M207 36H267" stroke="white" strokeWidth="2" opacity=".6"/>
  </g>
  <path fill={mid} opacity=".24" d="M0 92L27 80 91 96 122 75 171 91 233 86 290 99 360 72V140H0Z"/>
  <g fill={mid} color={mid}>
    {slug==='arabic'&&<><Spire x={80} y={50}/><Dome x={124} y={93} s={.68}/><Dome x={180} y={85} s={1.13}/><Dome x={236} y={93} s={.68}/><Spire x={270} y={57}/></>}
    {slug==='english'&&<>
     <path d="M37 126V97H50L56 72 62 97H151V73H165V98H239V86H254V112H292V140H37Z"/>
     {Array.from({length:24},(_,i)=><path key={i} transform={'translate('+(i*8+57)+' 0)'} d="M0 98V90M0 103V115" stroke={mid} strokeWidth="3"/>)}
     <path fill={deep} d="M118 126V53H115L121 45V38L131 22 133 6 135 22 145 38V45L151 53H148V126Z"/>
     <circle cx="133" cy="67" r="11" fill="white"/><path d="M133 59V67L138 70M120 83H146M123 89V116M130 89V116M137 89V116M144 89V116" fill="none" stroke={mid} strokeWidth="2"/>
     <circle cx="237" cy="80" r="38" fill="none" stroke={mid} strokeWidth="2"/>
     {Array.from({length:16},(_,i)=><g key={i} transform={'rotate('+(i*22.5)+' 237 80)'}><path d="M237 42V80" stroke={mid} opacity=".68"/><circle cx="237" cy="42" r="2.8"/></g>)}
     <path d="M222 124 237 80 252 124" fill="none" stroke={deep} strokeWidth="3"/>
    </>}
    {slug==='russian'&&<><Dome x={119} y={88} s={.79} round/><Dome x={169} y={67} s={.88} round/><Dome x={216} y={85} s={.7}/><Dome x={250} y={96} s={.54} round/><g color={deep}><Dome x={144} y={102} s={.8}/><Dome x={194} y={93} s={.95} round/></g></>}
    {slug==='chinese'&&<>{[45,67,90,114].map((y,i)=><g key={y} transform={`translate(150 ${y}) scale(${1+i*.18} 1)`}><path d="M-27 26V2H27V26Z"/><path fill={deep} d="M-46 2Q-35 8 0 -16Q35 8 46 2Q38 15 0 10Q-38 15 -46 2"/></g>)}<path d="M150 40V16" stroke={deep} strokeWidth="2"/></>}
  </g>
  <path fill={deep} d="M0 108 27 103 42 115 65 110 86 122H228L271 114 291 97 318 104 360 96V140H0Z"/>
  <path fill={mid} opacity=".5" d="M0 124Q68 119 135 132T360 115V140H0Z"/>
  <path stroke={deep} strokeLinecap="round" strokeWidth="1.8" fill="none" d="M60 40Q65 39 68 43Q69 38 75 37M82 31Q86 30 89 33Q90 29 94 29"/>
 </svg>
}
