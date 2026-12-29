import {m} from 'motion/react'
import { tr } from '../i18n.js'
import { Heart, Scale } from 'lucide-react'
import { useLibrary } from '../lib/library'
import { useAccount } from '../lib/account'
export function HeartButton({ type = 'course', id }) {
  const { favorites, change } = useLibrary()
  const key = type + ':' + id
  const active = favorites.includes(key)
  if (!id) return null
  return (
    <m.button whileTap={{scale:.87}} transition={{type:"spring",stiffness:460,damping:24}}
      className="heart"
      aria-label={active ? tr('Из избранного убрать') : tr('В избранное')}
      aria-pressed={active}
      onClick={() => change('favorites', active ? favorites.filter((x) => x !== key) : [key, ...favorites])}
    >
      <Heart size={20} fill={active ? 'currentColor' : 'none'} />
    </m.button>
  )
}
export function CompareButton({ id }) {
  const { comparison, change } = useLibrary()
  const { notify } = useAccount()
  const active = comparison.includes(id)
  return (
    <m.button whileTap={{scale:.87}} transition={{type:"spring",stiffness:460,damping:24}}
      className="heart"
      aria-label={active ? tr('Убрать из сравнения') : tr('Сравнить')}
      aria-pressed={active}
      onClick={() =>
        !active && comparison.length >= 4
          ? notify(tr('Можно сравнить до четырёх курсов.'))
          : change('comparison', active ? comparison.filter((x) => x !== id) : [...comparison, id])
      }
    >
      <Scale size={20} />
    </m.button>
  )
}
