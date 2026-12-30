import { chromium, expect } from '@playwright/test'
import config from '../playwright.config.mjs'
import { argv } from 'node:process'
const browser = await chromium.launch(config.use.launchOptions)
try {
  const page = await browser.newPage({
    baseURL: 'http://127.0.0.1:5193',
    locale: 'ru-RU',
    reducedMotion: 'reduce',
  })
  const errors = []
  page.on('pageerror', (e) => {
    console.log('Page error', e.name)
    errors.push(e.name)
  })
  page.on('console', (e) => {
    if (e.type() === 'error')
      errors.push(
        e
          .text()
          .slice(0, 22)
          .replace(/https?:.*/, 'resource'),
      )
  })
  page.setDefaultTimeout(65000)
  if (argv.includes('--live')) {
    await page.goto('/ai')
    for (const prompt of argv.includes('--uz')
      ? ['Toshkentda ingliz tili kurslari']
      : ['Хочу учить китайский язык до 700 тысяч сум', 'А онлайн?', 'Toshkentda ingliz tili kurslari']) {
      if (prompt.startsWith('Tosh')) await page.goto('/ai?lang=uz')
      const input = page.locator('textarea')
      await input.fill(prompt)
      await expect(page.locator('.composer .primary')).toBeEnabled({ timeout: 65000 })
      const response = page.waitForResponse((r) => r.url().endsWith('/api/assistant'))
      await input.press('Enter')
      const result = await response
      await expect(page.locator('.thread .turn').last().locator('.bubble')).toHaveText(prompt, {
        timeout: 45000,
      })
      const last = page.locator('.thread .turn').last()
      expect(result.status()).toBe(200)
      await expect(last.locator('.speaker')).toHaveText('Gemini')
      await expect(last.locator('.ai-advice')).toBeVisible()
      await expect(last.locator('article.course').first()).toBeVisible()
      console.log('Gemini', result.status(), 'cards', await last.locator('article.course').count())
      await page.waitForTimeout(12000)
    }
    const link = page.locator('.thread .turn').last().locator('a[href^="/compare?"]')
    await link.click()
    await expect(page.locator('.from-chat')).toBeVisible()
    await page.locator('.edit-comparison').click()
    await expect(page.locator('.compare-form input').first()).not.toHaveValue('')
    await page.locator('.compare-form input').nth(1).fill('900000')
    await page.locator('.compare-page button.primary').first().click()
    await page.locator('.verdict, .compare-page [role=alert]').first().waitFor()
    await page.screenshot({ path: 'screenshots/midnight-report.png' })
    if (!(await page.locator('.verdict').count()))
      throw Error(
        'Comparison failed: ' + (await page.locator('.compare-page [role=alert]').first().innerText()),
      )
    console.log(
      'Comparison',
      await page.locator('.verdict').count(),
      await page.locator('.compare-page [role=alert]').allTextContents(),
    )
  } else {
    for (const path of ['/', '/ai', '/compare']) {
      await page.goto(path)
      await page.locator('main form .primary, main.compare-page').first().waitFor()
      for (const width of [320, 360, 375, 390, 430, 1280]) {
        await page.setViewportSize({ width, height: width === 320 ? 650 : 850 })
        await page.waitForTimeout(330)
        const sizes = await page.evaluate(() => [
          document.documentElement.scrollWidth,
          document.querySelector('.composer')?.getBoundingClientRect().bottom,
          document.querySelector('.dock')?.getBoundingClientRect().top,
        ])
        console.log(path, width, sizes)
        if (sizes[0] > width + 1) errors.push(path + width)
        if ([320, 390, 1280].includes(width))
          await page.screenshot({ path: 'screenshots/midnight-' + path.slice(1) + width + '.png' })
      }
    }
  }
  console.log('errors', errors)
  expect(errors).toEqual([])
} finally {
  await browser.close()
}
