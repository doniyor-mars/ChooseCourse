import { test, expect } from './offline.mjs'
import { Buffer } from 'node:buffer'
const data = { centers: [{ id: 'c1', name: 'Local center', verification: 'verified' }] }
const user = {
  id: '10000000-0000-4000-8000-000000000004',
  email: 'student@example.invalid',
  app_metadata: { provider: 'email' },
  user_metadata: {},
  aud: 'authenticated',
  role: 'authenticated',
}
const session = {
  user,
  expires_in: 3600,
  refresh_token: 'local-test',
  token_type: 'bearer',
  access_token: [
    'header',
    Buffer.from(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString(
      'base64url',
    ),
    'test',
  ].join('.'),
}
test.beforeEach(async ({ page }) => {
  await page.route('**/auth/v1/**', (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop()
    return r.fulfill({ json: name === 'token' ? session : name === 'logout' ? {} : user })
  })
  await page.route('**/rest/v1/**', (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop()
    const single = r.request().headers().accept?.includes('object')
    let rows = data[name] || []
    if (name === 'profiles') rows = [{ id: user.id, role: 'admin', private_history: false }]
    if (name === 'user_library') rows = [{ id: user.id, history: [], comparison: [], favorites: [] }]
    return r.fulfill({ json: single ? rows[0] || {} : rows })
  })
})
async function login(page) {
  await page.goto('/auth?mode=login')
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.getByLabel('Пароль', { exact: true }).fill('Local-test-1')
  await page.locator('form .primary').click()
  await expect(page.getByRole('heading', { name: 'Мой профиль' })).toBeVisible()
}

test('Администратор публикует центр, филиал и курс через перехваченные запросы', async ({ page }) => {
  await login(page)
  for (const table of ['centers', 'branches', 'courses']) {
    let sent
    await page.route('**/rest/v1/' + table + '*', (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      sent = route.request().postDataJSON()
      return route.fulfill({ json: { id: 'local' } })
    })
    await page.goto('/admin?tab=' + table)
    await page.getByRole('button', { name: 'Добавить', exact: true }).click()
    if (table !== 'centers')
      await page.getByRole('combobox', { name: 'Центр', exact: true }).selectOption('c1')
    if (table !== 'branches') await page.getByLabel('Название', { exact: true }).fill('Local preview')
    if (table === 'courses') {
      const min = page.getByLabel('Цена от', { exact: true })
      await min.fill('1 200 000')
      await page.getByLabel('Цена до', { exact: true }).fill('1\u00a0000\u00a0000')
      await page.getByRole('button', { name: 'Предпросмотр' }).click()
      await expect(page.getByText('Проверьте диапазон цен')).toBeVisible()
      expect(sent).toBeUndefined()
      await min.fill('300 000')
    }
    await page.getByRole('button', { name: 'Предпросмотр' }).click()
    await page
      .getByRole('button', {
        name: table === 'centers' ? 'Подтвердить и опубликовать' : 'Опубликовать сразу',
      })
      .click()
    await expect.poll(() => sent?.publication).toBe('published')
    if (table === 'centers') expect(sent.verification).toBe('verified')
    else expect(sent.center_id).toBe('c1')
    if (table === 'courses') expect(sent).toMatchObject({ price_min: 300000, price_max: 1000000 })
  }
})
