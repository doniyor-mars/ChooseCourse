// Browser integration with the real SQL import and intercepted transport, never a live Auth or Gemini test.
import { chromium, expect } from '@playwright/test'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve, sep } from 'node:path'
const data = JSON.parse(readFileSync('directory-browser.local', 'utf8'))
const byId = new Map(data.centers.map((c) => [c.id, c]))
data.courses = data.courses.map((c) => ({ ...c, centers: byId.get(c.center_id) }))
const target = 'http://127.0.0.1:4179'
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const browser = await chromium.launch(existsSync(edge) ? { executablePath: edge } : {})
const page = await browser.newPage({
  locale: 'ru-RU',
  baseURL: target,
  viewport: { width: 1340, height: 900 },
})
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
let mode = 'quota',
  authCalls = 0,
  pkce = 0,
  release
const wait = new Promise((r) => {
  release = r
})
const root = resolve('dist')
await page.route('**/*', async (route) => {
  const request = route.request(),
    url = new URL(request.url()),
    path = url.pathname
  if (path.startsWith('/rest/v1/')) {
    const name = path.split('/').at(-1)
    const rows = data[name] || []
    const start = Number(url.searchParams.get('offset') || 0)
    const slice = rows.slice(start, start + Number(url.searchParams.get('limit') || 500))
    return route.fulfill({
      json: slice,
      headers: {
        'access-control-expose-headers': 'Content-Range',
        'content-range': (slice.length ? start + '-' + (start + slice.length - 1) : '*') + '/' + rows.length,
      },
    })
  }
  if (path === '/api/assistant') {
    if (mode === 'hold') await wait
    if (mode === 'quota' || mode === 'hold') return route.fulfill({ status: 429, json: { mode: 'quota' } })
    const { ids } = request.postDataJSON()
    return route.fulfill({
      contentType: 'application/x-ndjson',
      body:
        [
          ...['fetch', 'cost', 'program', 'location', 'match', 'recommend'].map((stage) => ({ stage })),
          ...ids.map((id) => ({
            item: { id, match: { score: null, facts: [] }, reasons: [], limitations: [] },
          })),
          { done: true, nominations: { match: [], price: [] } },
        ]
          .map((x) => JSON.stringify(x))
          .join('\n') + '\n',
    })
  }
  if (path.includes('/auth/v1/')) {
    if (path.endsWith('/settings'))
      return route.fulfill({ json: { external: { google: true, email: true } } })
    if (path.endsWith('/authorize')) {
      if (
        url.searchParams.get('code_challenge') &&
        url.searchParams.get('redirect_to')?.startsWith(target + '/auth/callback')
      )
        pkce++
      return route.fulfill({ status: 302, headers: { location: target + '/?code=invalid-test-code' } })
    }
    if (path.endsWith('/token')) authCalls++
    return route.fulfill({ status: 400, json: { error_code: 'bad_code_verifier', msg: 'Invalid test code' } })
  }
  if (url.origin !== target) return route.abort()
  const file = resolve(root, '.' + decodeURIComponent(path))
  if (!file.startsWith(root + sep) && file !== root) return route.abort()
  return route.fulfill({
    path: existsSync(file) && statSync(file).isFile() ? file : resolve(root, 'index.html'),
  })
})
const shot = (name) => page.screenshot({ path: 'screenshots/expansion-' + name + '.png' })
const btn = (name) => page.getByRole('button', { name, exact: true })
try {
  await page.goto('/auth')
  await btn('Войти через Google').click()
  await expect(page.getByRole('alert')).toContainText('браузере', { timeout: 10000 })
  expect(pkce).toBe(1)
  expect(authCalls).toBe(1)
  console.log('PKCE redirect, single code exchange and rejection OK')
  for (const [q, city, match] of [
    ['арабский', 'Ташкент', 'Арабский'],
    ['итальянский', 'Ташкент', 'Итальянский'],
    ['футбол', 'Самарканд', 'Футбол'],
    ['автошколы', 'Ташкент', 'Категория B'],
    ['English на Чиланзаре', 'Ташкент', 'Чиланзар'],
    ['Fullstack', 'Наманган', 'United IT Clubs'],
  ]) {
    await page.goto('/?' + new URLSearchParams({ city, search: q }))
    await expect(page.locator('article').filter({ hasText: match }).first()).toBeVisible({ timeout: 15000 })
    console.log('search', q, city)
  }
  const reg = data.centers.find((c) => c.name === 'Registon')
  await page.goto('/centers/' + reg.id)
  await expect(page.locator('.branch-line')).toHaveCount(reg.branches.length, { timeout: 15000 })
  const ids = data.courses
    .filter((x) => x.centers.name === 'City Chess' && x.payment_period === 'lesson')
    .map((c) => c.id)
  await page.goto('/compare?ids=' + ids.join(','))
  await expect(page.locator('thead th')).toHaveCount(3, { timeout: 15000 })
  await expect(page.locator('.compare-scroll')).toContainText(/160\s*000/)
  await expect(page.locator('.compare-scroll a[href^="https://citychess.uz"]').first()).toBeAttached()
  await expect(page.locator('.compare-scroll .cc-mark').first()).toHaveText('CC')
  await page.getByPlaceholder('Английский').fill('Шахматы')
  await shot('desktop')
  const analyze = btn('Сравнить с AI')
  await analyze.click()
  await expect(page.getByRole('alert')).toContainText('Лимит')
  await expect(page.locator('table')).toBeVisible()
  mode = 'hold'
  await analyze.click()
  await expect(page.getByRole('progressbar')).toBeVisible()
  await btn('Отменить').click()
  release()
  await expect(analyze).toBeFocused()
  mode = 'done'
  await analyze.click()
  await expect(page.locator('.analysis section')).toHaveCount(2)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await btn('Варианты и параметры').click()
  await page.getByLabel('Только различия').check()
  await page.evaluate(() => window.scrollTo(0, 0))
  await shot('phone')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await page.goto('/ai')
  await page.getByLabel('Сообщение').fill('Найди футбольную секцию в Самарканде')
  mode = 'quota'
  await btn('Подобрать курсы').click({ timeout: 15000 })
  await expect(page.locator('article').first()).toContainText('Футбол')
  await page.goto('/?city=Ташкент')
  await btn('Все категории').click({ timeout: 15000 })
  await page.getByLabel('Поиск по категориям').fill('Итал')
  await expect(page.getByRole('dialog')).toContainText('Итальянский')
  await shot('subjects')
  await page.keyboard.press('Escape')
  await expect(btn('Все категории')).toBeFocused()
  expect(errors).toEqual([])
  console.log(
    'Branch list, price evidence, compare, motion, cancel, quota, assistant fallback, mobile and keyboard OK',
  )
} finally {
  await browser.close()
}
