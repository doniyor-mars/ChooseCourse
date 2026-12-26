// One-off migration: replace legacy palette literals in CSS with semantic tokens.
// Keeps all structural/layout rules intact while handing color control to identity.css.
import { readFileSync, writeFileSync } from 'node:fs'

const files = ['index.css', 'ui.css', 'market.css', 'directory.css', 'expansion.css', 'studio.css']
const map = {
  // canvas & surfaces
  '#fafbf8': 'var(--canvas)', '#f8f9fc': 'var(--canvas)', '#f7f9fd': 'var(--canvas)',
  '#fff': 'var(--surface)', '#ffffff': 'var(--surface)',
  '#e0f3ea': 'var(--soft)', '#eeefff': 'var(--soft)', '#edeeff': 'var(--soft)',
  '#ebf0ff': 'var(--soft)', '#eaf3ff': 'var(--soft)', '#dcf0e7': 'var(--soft)',
  '#e6f4ed': 'var(--soft)', '#f1f7f4': 'var(--soft)', '#dbf2df': 'var(--soft)',
  '#e7f5ed': 'var(--soft)', '#effbf3': 'var(--soft)', '#eef5ff': 'var(--soft)',
  '#e0edff': 'var(--soft)', '#e9f4ff': 'var(--soft)', '#d5e8ff': 'var(--soft)',
  '#ffecf0': 'var(--danger-soft)', '#fff0f0': 'var(--danger-soft)',
  '#fff0f2': 'var(--danger-soft)', '#f5d2da': 'var(--danger-soft)',
  '#ffcdd7': 'var(--danger-soft)', '#e0edff': 'var(--soft)',
  // borders
  '#cbdcd6': 'var(--line)', '#dbe6e0': 'var(--line)', '#dce6e0': 'var(--line)',
  '#e0e4ee': 'var(--line)', '#e1e5ed': 'var(--line)', '#dfe5ef': 'var(--line)',
  '#c3d8d0': 'var(--line)', '#d7e3de': 'var(--line)', '#d2e2da': 'var(--line)',
  '#d9e6e0': 'var(--line)', '#86b8a6': 'var(--line-strong)', '#b2d4c5': 'var(--line-strong)',
  '#accbff': 'var(--line-strong)', '#abc8fa': 'var(--line-strong)', '#dce8ff': 'var(--line)',
  // ink & muted
  '#143933': 'var(--ink)', '#153c34': 'var(--ink)', '#12203c': 'var(--ink)',
  '#101828': 'var(--ink)', '#123e34': 'var(--ink)', '#133c35': 'var(--ink)',
  '#1f4039': 'var(--ink)', '#162e2b': 'var(--ink)', '#482535': 'var(--ink)',
  '#526963': 'var(--muted)', '#53637c': 'var(--muted)', '#58657b': 'var(--muted)',
  '#55647b': 'var(--muted)', '#415576': 'var(--muted)', '#243768': 'var(--ink)',
  '#182946': 'var(--ink)', '#223b69': 'var(--ink)', '#293e60': 'var(--muted)',
  '#355795': 'var(--info)', '#24428c': 'var(--info)',
  // primary CTAs
  '#125e51': 'var(--primary)', '#145b4e': 'var(--primary)', '#155e52': 'var(--primary)',
  '#154e46': 'var(--primary)', '#0b473c': 'var(--primary-hover)', '#4f46e5': 'var(--primary)',
  '#4338ca': 'var(--primary-hover)', '#284fd5': 'var(--primary)', '#315bea': 'var(--primary)',
  '#2246c8': 'var(--primary-hover)', '#395fdd': 'var(--primary)', '#3455c9': 'var(--primary-hover)',
  '#155345': 'var(--primary)', '#12795c': 'var(--success)', '#0d553d': 'var(--success)',
  '#557bcb': 'var(--info)', '#527ff9': 'var(--info)',
  // accents and state colors
  '#cf5422': 'var(--accent)', '#c33c51': 'var(--danger)', '#cd3344': 'var(--danger)',
  '#a52136': 'var(--danger)', '#c72a4f': 'var(--danger)', '#93283a': 'var(--danger-hover)',
  '#299780': 'var(--success)', '#158574': 'var(--accent)',
  // night-mode surfaces & text (remapped to dark theme tokens)
  '#182e29': 'var(--surface)', '#385149': 'var(--line)', '#25463c': 'var(--soft)',
  '#0e201c': 'var(--canvas)', '#101522': 'var(--canvas)', '#191f31': 'var(--surface)',
  '#30365c': 'var(--soft)', '#353f55': 'var(--line)', '#0c1321': 'var(--canvas)',
  '#151f32': 'var(--surface)', '#2d3a51': 'var(--line)', '#213353': 'var(--soft)',
  '#182848': 'var(--soft)', '#b0efd0': 'var(--ink)', '#edf9f4': 'var(--ink)',
  '#a4dbcb': 'var(--muted)', '#f5f6ff': 'var(--ink)', '#b4bfd6': 'var(--muted)',
  '#b6b5ff': 'var(--accent)', '#f1f5ff': 'var(--ink)', '#acbcd8': 'var(--muted)',
  '#9bbaff': 'var(--info)', '#bbc5dc': 'var(--muted)',
}

for (const name of files) {
  const path = `src/${name}`
  let css = readFileSync(path, 'utf8')
  css = css.replace(/#[0-9a-fA-F]{3,8}\b/g, (hex) => {
    const lower = hex.toLowerCase()
    if (map[lower]) return map[lower]
    // Convert alpha-bearing hex shadows/tints to ink-based rgba.
    if (hex.length === 8) {
      const alpha = (parseInt(hex.slice(6, 8), 16) / 255).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
      return `rgb(20 28 47 / ${alpha || 0.02})`
    }
    if (hex.length === 4) {
      const alpha = (parseInt(hex[3] + hex[3], 16) / 255).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')
      return `rgb(20 28 47 / ${alpha || 0.2})`
    }
    return 'var(--ink)'
  })
  writeFileSync(path, css)
}
console.log('Tokenized', files.length, 'stylesheets')
