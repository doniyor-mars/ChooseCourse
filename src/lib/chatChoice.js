// Transfer explicit preferences through browser history, never through shareable URLs.
export function chatChoice(params, tree) {
  const name = tree?.get(Number(params.category))?.at(-1)?.name
  return {
    subject: String(name || params.search || '')
      .trim()
      .slice(0, 80),
    max: /^\d{1,9}$/.test(params.max) ? String(params.max) : '',
    period: 'month',
    format: ['online', 'offline', 'hybrid'].includes(params.format) ? params.format : '',
    age: ['teens', 'children', 'adults'].includes(params.age) ? params.age : '',
    schedule: params.schedule === 'evening' ? 'evening' : '',
  }
}

// Short follow-ups retain the language of the last explicit question.
export function replyLanguage(text, fallback) {
  if (/[ўқғҳ]/iu.test(text)) return 'uz'
  if (/[а-яё]/iu.test(text)) return 'ru'
  if (
    /\b(?:qanday|qancha|kurslari?|kurslar|qaysi|uchun|topib|o.rgan|ingliz|tili|taqqosla|kerak|bo.yicha|menga|arzonroq|narxi|kechqurun|faqat|oyiga|izlayapman|toshkentda)\b/iu.test(
      text,
    )
  )
    return 'uz'
  if (/\b(?:find|which|where|how|what|courses|please|looking|compare|recommend)\b/i.test(text)) return 'en'
  return fallback
}
