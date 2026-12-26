import { tr } from '../i18n.js'
export function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    console.warn(tr('Не удалось прочитать локальные настройки.'))
    return fallback
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    console.warn(tr('Браузер не разрешил сохранить настройки.'))
    return false
  }
}
