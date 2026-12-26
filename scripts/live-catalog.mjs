// Read-only integration check. Only serve the local build from disk.
// Supabase and Geoapify requests always use the browser's network.
import { chromium } from 'playwright'
import { existsSync, statSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import assert from 'node:assert/strict'
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const browser = await chromium.launch(existsSync(edge) ? { executablePath: edge } : {})
try {
  const page = await browser.newPage({ locale: 'ru-RU' })
  const base = 'http://localhost:5173'
  const root = resolve('dist')
  await page.route(base + '/**', (route) => {
    const f = resolve(root, '.' + new URL(route.request().url()).pathname)
    if (f !== root && !f.startsWith(root + sep)) return route.abort()
    return route.fulfill({ path: existsSync(f) && statSync(f).isFile() ? f : resolve(root, 'index.html') })
  })
  const failures = []
  page.on('pageerror', (e) => failures.push(e.name))
  page.on('requestfailed', (req) => {
    if (req.failure()?.errorText !== 'net::ERR_ABORTED')
      failures.push([new URL(req.url()).pathname, req.failure()?.errorText])
  })
  const courses = page
    .waitForResponse(
      (r) => r.url().startsWith('https://jasiixmhdbrarmevkkrb.supabase.co/rest/v1/courses?'),
      { timeout: 20000 },
    )
    .catch((e) => {
      console.error(e.name, failures)
      throw e
    })
  await page.goto(base)
  assert.ok((await courses).ok())
  await page.locator('article h3').first().waitFor()
  const search = page.getByLabel('Поиск по каталогу')
  for (const term of ['English', 'Python']) {
    await search.fill(term)
    await page.waitForURL((u) => u.searchParams.get('search') === term)
    await page.locator('article h3').filter({ hasText: term }).first().waitFor()
  }
  await search.clear()
  await page.waitForURL((u) => !u.searchParams.has('search'))
  await page.getByLabel('Цена от', { exact: true }).fill('300 000')
  await page.getByLabel('Цена до', { exact: true }).fill('1 000 000')
  await page.getByRole('combobox', { name: 'Район', exact: true }).selectOption({ label: 'Чиланзар' })
  await page.locator('article').filter({ hasText: 'English Club' }).first().waitFor()
  await page.getByText('Сбросить всё', { exact: true }).click()
  for (const width of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 860 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }
  assert.deepEqual(failures, [])
  console.log('Production catalog passed')
} finally {
  await browser.close()
}
