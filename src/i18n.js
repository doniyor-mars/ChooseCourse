import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import entries from './translations.js'
const browser = typeof document !== 'undefined'
function choose() {
  if (!browser) return 'ru'
  let saved
  try {
    saved = JSON.parse(localStorage.getItem('cc-lang'))
  } catch {
    console.warn('Storage unavailable')
  }
  const code = new URLSearchParams(location.search).get('lang') || saved || navigator.language.split('-')[0]
  return ['ru', 'en', 'uz'].includes(code) ? code : 'ru'
}
export const language = choose()
export const locale = { ru: 'ru-RU', en: 'en-GB', uz: 'uz-UZ' }[language]
const resources = Object.fromEntries(
  ['en', 'uz', 'ru'].map((lng, i) => [
    lng,
    { translation: Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, v[i] || k])) },
  ]),
)
i18n
  .use(initReactI18next)
  .init({
    lng: language,
    fallbackLng: 'ru',
    resources,
    initImmediate: false,
    keySeparator: false,
    nsSeparator: false,
    interpolation: { escapeValue: false },
  })
if (browser) document.documentElement.lang = language
export const tr = (key) => key.replace(key.trim(), () => i18n.t(key.trim()))
export function changeLanguage(lng) {
  try {
    localStorage.setItem('cc-lang', JSON.stringify(lng))
  } catch {
    console.warn('Storage unavailable')
  }
  const url = new URL(location.href)
  url.searchParams.set('lang', lng)
  location.assign(url)
}
export const localized = (row) => ({
  ...row,
  ...Object.fromEntries(
    ['name', 'title', 'description', 'program', 'schedule', 'duration_text']
      .filter((k) => typeof row?.translations?.[language]?.[k] === 'string')
      .map((k) => [k, row.translations[language][k]]),
  ),
})
