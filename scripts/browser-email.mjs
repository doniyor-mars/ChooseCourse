// Interactive smoke test. No tracing, request bodies, screenshots or credential output.
import { chromium } from '@playwright/test'
import { loadEnvFile, env } from 'node:process'
import config from '../playwright.config.mjs'

loadEnvFile()
const origin = new URL(env.VITE_SUPABASE_URL).origin
const browser = await chromium.launch({ ...config.use.launchOptions, headless: false })
let step = 'Открытие приложения'
try {
  const page = await browser.newPage({ locale:'ru-RU', baseURL:'http://127.0.0.1:5193' })
  const sent = []
  function authRequest(response) {
    const url = new URL(response.url())
    if (url.origin !== origin || response.request().method() !== 'POST') return
    const path = url.pathname
    if (!['/auth/v1/otp','/auth/v1/verify','/auth/v1/logout'].includes(path)) return
    console.log(path, response.status())
    if (response.ok) sent.push(path)
  }
  page.on('response', authRequest)
  await page.goto('/auth?mode=otp&next=%2Fprofile')
  await page.locator('.code-form').waitFor({timeout:15000})
  step = 'Получение письма и ввод кода'
  console.log('Введите собственный тестовый email и полученный код только в открытом окне ChooseCourse.')
  await page.waitForURL('**/profile',{timeout:300000})
  if (!sent.includes('/auth/v1/otp') || !sent.includes('/auth/v1/verify')) throw Error()
  step = 'Восстановление сессии'
  await page.reload()
  const logout = page.getByRole('button',{name:'Выйти',exact:true})
  await logout.waitFor({timeout:30000})
  console.log('Проверка OTP и восстановление сессии прошли. Нажмите «Выйти» в профиле.')
  step = 'Выход и защита профиля'
  await page.waitForURL('http://127.0.0.1:5193/',{timeout:120000})
  if (!sent.includes('/auth/v1/logout')) throw Error()
  await page.goto('/profile')
  await page.waitForURL(/\/auth\?next=/,{timeout:15000})
  console.log('Сессия завершена. Профиль снова требует авторизации.')
} catch {
  console.error('Проверка не завершена. Этап — ' + step)
  process.exitCode = 1
} finally {
  await browser.close()
}
