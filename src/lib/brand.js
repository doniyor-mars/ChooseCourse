import brands from './brands.json' with {type:'json'}
export function identity(center) {
  const name = center?.originalName || center?.name
  const key = /^regist[oa]n(?: learning center| lc)?$/i.test(name) ? 'Registon' : name
  const known = Object.hasOwn(brands,key) ? brands[key] : null
  if (center?.logo) return { ...known, logo:center.logo, color:name==='Гёте-Институт Узбекистан'?'#92b719':known?.color }
  return known || {}
}
export function brandStyle(center) {
  const brand = identity(center)
  const color = brand.color || '#53565c'
  const seed = parseInt(color.slice(1),16) || 0
  return {
    '--school':color,
    '--school-secondary':brand.secondary || 'color-mix(in srgb,var(--school) 52%,#101114)',
    '--school-accent':brand.accent || 'color-mix(in srgb,var(--school) 62%,white)',
    '--school-angle':brand.angle || (25 + seed % 130) + 'deg',
    '--school-pattern':brand.pattern || (seed%2?'var(--rings)':'var(--lines)'),
    '--school-font':brand.font || 'var(--editorial)',
    '--school-ground':brand.background || 'var(--surface)'
  }
}
