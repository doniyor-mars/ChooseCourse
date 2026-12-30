import { test, expect } from './offline.mjs'
import { catalogData } from './catalog-data.mjs'
import { mkdir } from 'node:fs/promises'

let data
test.beforeAll(() => {
  const snapshot=catalogData()
  data = snapshot.data
  data.centers = snapshot.centers.map(c=>({...c,branches:[]}))
})
test.beforeEach(async ({ page }) => {
  await page.route('**/rest/v1/**', (route) => {
    const table = new URL(route.request().url()).pathname.split('/').pop()
    const rows = data[table] || []
    return route.fulfill({
      json: rows,
      headers: {
        'access-control-expose-headers': 'Content-Range',
        'content-range': (rows.length ? '0-' + (rows.length - 1) : '*') + '/' + rows.length,
      },
    })
  })
  await page.route('**/auth/v1/settings', (route) => route.fulfill({ json: { external: { google: false } } }))
  await page.route('**/api/assistant', (route) => route.fulfill({ status: 503, json: { mode: 'rules' } }))
})

const widths = [320, 375, 390, 430, 768, 1024, 1440, 1920]
const routes = ['/', '/courses', '/centers', '/ai', '/auth', '/compare', '/favorites', '/tashkent/chilanzar']

for (const width of widths) {
  test(`Адаптивность ${width}px: все основные страницы без горизонтальной прокрутки`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    for (const route of routes) {
      await page.goto(route)
      await page.waitForLoadState('networkidle')
      const overflow = await page.evaluate(() => ({
        doc: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        win: window.innerWidth,
      }))
      expect(overflow.doc, `document overflow on ${route}`).toBeLessThanOrEqual(width + 1)
      expect(overflow.body, `body overflow on ${route}`).toBeLessThanOrEqual(width + 1)
      if ([320, 390, 768, 1440].includes(width)) {
        await mkdir('screenshots/redesign', { recursive: true })
        const name = route === '/' ? 'home' : route.replaceAll(/[/:]/g, '-').replace(/^-/, '') || 'root'
        await page.screenshot({ path: `screenshots/redesign/${width}-${name}.png`, fullPage: false })
      }
    }
  })
}

test('Мобильная навигация и тёмная тема не ломают компоновку', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  await expect(page.locator('.site-head nav a[href="/courses"]')).toBeVisible()
  await page.getByRole('button',{name:'Светлая тема'}).click()
  await expect(page.locator('html')).not.toHaveClass('night')
  await page.getByRole('button',{name:'Тёмная тема'}).click()
  await expect(page.locator('html')).toHaveClass('night')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(overflow).toBeLessThanOrEqual(376)
  await page.goto('/ai')
  await expect(page.getByLabel('Сообщение')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(376)
})

test('Новая дизайн-система: палитра, карточка входа и мобильная панель навигации', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/auth')
  await expect(page.locator('.auth.panel')).toBeVisible()
  const authWidth = await page.locator('.auth.panel').evaluate((el) => el.getBoundingClientRect().width)
  expect(authWidth).toBeLessThan(520)
  await page.screenshot({ path: 'screenshots/redesign/1440-auth-final.png' })
  await page.goto('/')
  await mkdir('screenshots/redesign', { recursive: true })
  await page.screenshot({ path: 'screenshots/redesign/1440-home-final.png' })
  await page.getByRole('button',{name:'Светлая тема'}).click()
  await expect(page.locator('html')).not.toHaveClass('night')
  await page.getByRole('button',{name:'Тёмная тема'}).click()
  await expect(page.locator('html')).toHaveClass('night')
  await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getComputedTiming().endTime<2000).map(a=>a.finished.catch(()=>{}))))
  await page.screenshot({ path: 'screenshots/redesign/1440-home-night.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: 'screenshots/redesign/390-home-final.png' })
  const nav = await page.evaluate(() =>
    [...document.querySelectorAll('.site-head nav a')].slice(0, 6).map((a) => Math.round(a.getBoundingClientRect().x)),
  )
  expect(nav).toHaveLength(6)
  expect(nav[0]).toBeGreaterThanOrEqual(0)
  expect(nav[5]).toBeLessThanOrEqual(346)
  for(let i=1;i<nav.length;i++)expect(nav[i]-nav[i-1]).toBeGreaterThanOrEqual(44)
})

test('Текст основных кнопок контрастный в обеих темах, заставка завершается один раз', async ({page})=>{
  await page.goto('/')
  await expect(page.locator('.opening .binding .symbol')).toBeVisible()
  await expect(page.locator('.opening .turn')).toHaveCount(5)
  await expect(page.locator('.intro')).toBeVisible()
  await expect(page.locator('.opening')).toHaveCount(0,{timeout:7000})
  expect(await page.evaluate(()=>localStorage.getItem('cc-opened'))).toBe('1')
  await page.reload()
  await expect(page.locator('.finder')).toBeVisible()
  await expect(page.locator('.opening')).toHaveCount(0)
  for(const theme of ['light','dark']){
    await page.emulateMedia({colorScheme:theme})
    for(const path of ['/','/auth','/auth?mode=otp','/ai','/compare']){
      await page.goto(path)
      await page.locator('form .primary,.compare-page .primary').first().waitFor()
      await page.waitForTimeout(400)
      const contrast=await page.locator('.orbit nav > a:last-child,main .primary').evaluateAll(nodes=>{
        function lum(color){
          const [r,g,b]=color.match(/\d+/g).slice(0,3).map(x=>Number(x)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
          return .2126*r+.7152*g+.0722*b
        }
        return nodes.filter(n=>n.getClientRects().length).map(n=>{
          const style=getComputedStyle(n)
          const a=lum(style.color),b=lum(style.backgroundColor)
          return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
        })
      })
      expect(Math.min(...contrast),theme+' '+path).toBeGreaterThanOrEqual(4.5)
    }
  }
})
