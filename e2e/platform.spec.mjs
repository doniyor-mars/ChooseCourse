import brands from '../src/lib/brands.json' with {type:'json'}
import { test, expect } from './offline.mjs'
import { catalogData } from './catalog-data.mjs'
import { Buffer } from 'node:buffer'
let data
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
    'e30',
    Buffer.from(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString(
      'base64url',
    ),
    'test',
  ].join('.'),
}
test.beforeAll(() => {
  const snapshot = catalogData()
  data = snapshot.data
  data.centers = snapshot.centers.map((c) => ({ ...c, branches: [] }))
  data.courses.forEach((c) => {
    c.centers.id = c.center_id
  })
})
test.beforeEach(async ({ page }) => {
  await page.route('**/api/otp',r=>{
    const {action,token}=r.request().postDataJSON()
    if(action!=='verify') return r.fulfill({json:{sent:true}})
    return token==='012345'?r.fulfill({json:session}):r.fulfill({status:400,json:{code:'otp_invalid'}})
  })
  await page.route('**/auth/v1/**', (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop()
    return r.fulfill({ json: name === 'token' ? session : name === 'logout' ? {} : user })
  })
  await page.route('**/rest/v1/**', (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop()
    const single = r.request().headers().accept?.includes('object')
    let rows = data[name] || []
    if (name === 'profiles') rows = [{ id: user.id, role: 'student', private_history: false }]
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
test('Каталог доступен без новых таблиц настроек и отзывов', async ({ page }) => {
  await page.route(/\/rest\/v1\/(settings|feedback)\?/, (route) =>
    route.fulfill({
      status: 404,
      json: { code: 'PGRST205', message: 'Could not find table in schema cache' },
    }),
  )
  await page.goto('/')
  await expect(page.locator('article')).toHaveCount(8)
  await page.getByRole('button', { name: 'Подробнее', exact: true }).first().click()
  await expect(page.getByText(/Нужна настройка базы данных/).first()).toBeVisible()
})
test('Восстановление пароля, истёкшая ссылка и смена с активной сессией', async ({ page }) => {
  await page.goto('/auth?mode=password')
  await page.getByText('Ссылка истекла. Запросить новую').click()
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.locator('form .primary').click()
  await page.getByLabel('Код из письма').fill('012345')
  await page.getByText('Подтвердить код').click()
  await expect(page).toHaveURL(/mode=password/)
  await page.getByLabel('Пароль', { exact: true }).fill('New-local-test-2')
  await page.locator('form .primary').click()
  await expect(page.getByRole('heading', { name: 'Мой профиль' })).toBeVisible()
})
test('Регистрация, вход, сессия, выход, запрет админки', async ({ page }) => {
  await page.goto('/profile')
  await expect(page).toHaveURL(/auth/)
  await page.getByText('Регистрация').click()
  await page.getByText('Регистрация с паролем').click()
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.getByLabel('Пароль', { exact: true }).fill('Local-test-1')
  await page.locator('form .primary').click()
  await expect(page.getByText(/Код отправлен/)).toBeVisible()
  await page.getByLabel('Код из письма').fill('012345')
  await page.getByText('Подтвердить код').click()
  await expect(page).toHaveURL(/\/profile$/)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Мой профиль' })).toBeVisible()
  await page.goto('/admin')
  await expect(page.getByText('Нет доступа к разделу')).toBeVisible()
  await page.goto('/profile')
  await page.getByText('Выйти', { exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
})
test('Избранное и сравнение после обновления', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('В избранное', { exact: true }).first().click()
  for (let i = 0; i < 5; i++)
    await page.locator('article').nth(i).getByLabel('Сравнить', { exact: true }).click()
  await page.reload()
  await page.getByRole('link', { name: /Сравнение/ }).click()
  await expect(page.locator('thead th')).toHaveCount(5)
  await page.getByLabel('Только различия').check()
  await page.getByLabel('Избранное', { exact: true }).click()
  await expect(page.getByLabel('Из избранного убрать')).toHaveCount(1)
  await page.getByLabel('Из избранного убрать').click()
  await expect(page.getByText('Здесь пока пусто')).toBeVisible()
})
test('Языки, тема, категория и SEO', async ({ page }) => {
  await page.goto('/courses/ielts')
  await expect(page.locator('article')).toHaveCount(1)
  await expect(page).toHaveTitle(/IELTS/)
  await expect(page.locator('link[hreflang]')).toHaveCount(3)
  await page.getByLabel('Язык', { exact: true }).selectOption('uz')
  await expect(page.getByText('Kurslar katalogi')).toBeVisible()
  await page.locator('.site-head select').selectOption('en')
  await expect(page.getByText('Course catalog')).toBeVisible()
  await page.getByLabel('Light mode').click()
  await expect(page.locator('html')).not.toHaveClass('night')
  await page.getByLabel('Dark mode').click()
  await page.reload()
  await expect(page.locator('html')).toHaveClass('night')
  await page.goto('/tashkent/chilanzar')
  await expect(page.locator('article')).toHaveCount(2)
})
test('Поиск помощника использует локальную SQL-фикстуру', async ({ page }) => {
  // This spec exercises offline search. Live model and production IDs belong to browser-live-ai.mjs.
  await page.route('**/api/assistant', route => route.fulfill({status:503,json:{mode:'rules'}}))
  await page.goto('/ai')
  await page.getByLabel('Сообщение').fill('Найди Frontend')
  await page.getByRole('button',{name:'Подобрать курсы'}).click()
  await expect(page.locator('article h3')).toHaveText(['Frontend'])
  await page.getByText('Записаться', { exact: true }).click()
  await expect(page.getByText('Войдите для отправки заявки')).toBeVisible()
})
test('Отправка формы только в перехваченный REST', async ({ page }) => {
  await login(page)
  await page.goto('/')
  let sent
  await page.route('**/rest/v1/applications*', (r) => {
    sent = r.request().postDataJSON()
    return r.fulfill({ status: 201 })
  })
  await page.getByText('Записаться', { exact: true }).first().click()
  await page.getByLabel('Имя', { exact: true }).fill('Тест')
  await page.getByLabel('Телефон').fill('900000000')
  await page.locator('dialog input[type=checkbox]').check()
  await page.getByText('Отправить заявку').click()
  await expect.poll(() => sent?.phone).toBe('+998900000000')
  expect(sent.consent).toBe(true)
})
async function asRole(page, role) {
  await page.route('**/rest/v1/profiles*', (r) =>
    r.fulfill({ json: { id: user.id, role, private_history: false } }),
  )
  await login(page)
}
test('Администратор видит общие уведомления только в админке и может открыть очередь цен', async ({
  page,
}) => {
  await asRole(page, 'admin')
  await page.route('**/rest/v1/notifications*', (route) => {
    const own = new URL(route.request().url()).searchParams.get('user_id') === 'eq.' + user.id
    return route.fulfill({ json: [{ id: '1', body: own ? 'Личная лента' : 'Общая лента' }] })
  })
  await page.goto('/profile?tab=notifications')
  await expect(page.getByText('Личная лента')).toBeVisible()
  await expect(page.getByText('Общая лента')).toHaveCount(0)
  await page.goto('/admin?tab=notifications')
  await expect(page.getByText('Общая лента')).toBeVisible()
  await page.getByRole('link', { name: 'Требует обновления' }).click()
  await expect(page.getByRole('heading', { name: 'Требует обновления' })).toBeVisible()
})
test('Админ создаёт черновик и проверяет файл перед импортом', async ({ page }) => {
  await asRole(page, 'admin')
  await page.goto('/admin?tab=centers')
  let created
  await page.route('**/rest/v1/centers*', (r) => {
    if (r.request().method() !== 'POST') return r.fallback()
    created = r.request().postDataJSON()
    return r.fulfill({ json: { id: 'local', ...created } })
  })
  await page.getByRole('button', { name: 'Добавить', exact: true }).click()
  await page.getByLabel('Название', { exact: true }).fill('Проверка')
  await page.getByRole('button', { name: 'Предпросмотр' }).click()
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect.poll(() => created?.publication).toBe('draft')
  await page.getByRole('link', { name: 'Import Center' }).click()
  await page.getByLabel('Источник', { exact: true }).fill('Локальная проверка')
  await page.getByLabel('URL источника').fill('https://example.invalid')
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'demo.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('name,phone\nSchool,1234'),
    })
  await page.getByRole('checkbox').check()
  await page.getByText('Предпросмотр').click()
  await expect(page.locator('td').filter({ hasText: 'School' }).first()).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByText('Экспорт Excel').click()
  const file = await download
  expect(file.suggestedFilename()).toBe('centers.xlsx')
  await page.locator('input[type=file]').setInputFiles({
    name: 'centers.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: await (await import('node:fs/promises')).readFile(await file.path()),
  })
  await page.getByText('Предпросмотр').click()
  await expect(page.getByText('Возможный дубль').first()).toBeVisible()
})
test('Владелец выбирает филиал, карта заполняет координаты', async ({ page }) => {
  await asRole(page, 'owner')
  const c = data.centers[0]
  await page.route('**/rest/v1/center_members*', (r) => r.fulfill({ json: [{ center_id: c.id }] }))
  await page.route('**/rest/v1/centers*', (r) => r.fulfill({ json: [{ ...c, verification: 'verified' }] }))
  await page.route('https://maps.geoapify.com/**', (r) => r.abort())
  await page.goto('/owner')
  await page.getByRole('button', { name: 'Филиалы' }).click()
  await page.getByRole('button', { name: 'Добавить', exact: true }).click()
  await page.locator('.leaflet-container').click({ position: { x: 190, y: 160 } })
  await expect(page.getByLabel('Широта')).not.toHaveValue('')
})
test('Бюджет профиля проверяется до отправки и сохраняется целым числом', async ({ page }) => {
  await login(page)
  const budgets = []
  await page.route('**/rest/v1/profiles*', (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback()
    const patch = route.request().postDataJSON()
    budgets.push(patch.budget)
    return route.fulfill({ json: { ...patch, id: user.id } })
  })
  const budget = page.getByLabel('Бюджет, сум')
  const save = page.getByRole('button', { name: 'Сохранить', exact: true })
  await budget.fill('2 147 483 648')
  await save.click()
  await expect(budget).toHaveJSProperty('validationMessage', 'Введите цену в целых сумах от нуля.')
  expect(budgets).toEqual([])
  await budget.fill('1\u202f000\u202f000')
  await save.click()
  await expect.poll(() => budgets).toEqual([1000000])
})
test('Профиль отклоняет файл неподдерживаемого типа', async ({ page }) => {
  await login(page)
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'test.txt', mimeType: 'text/plain', buffer: Buffer.from('bad') })
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByText('Неверный формат или размер изображения.')).toBeVisible()
})

test('Аватар преобразован в WebP и загружается только в папку пользователя', async ({ page }) => {
  await login(page)
  let objectPath
  await page.route('**/storage/v1/**', (r) => {
    objectPath = new URL(r.request().url()).pathname
    return r.fulfill({ json: { Key: 'avatars/' + user.id + '/avatar.webp' } })
  })
  let patch
  await page.route('**/rest/v1/profiles*', (r) => {
    if (r.request().method() !== 'PATCH') return r.fallback()
    patch = r.request().postDataJSON()
    return r.fulfill({ json: { ...patch, id: user.id } })
  })
  await page.locator('input[type=file]').setInputFiles('src/assets/hero.png')
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect.poll(() => patch?.avatar).toMatch(new RegExp('^' + user.id + '/[a-z0-9-]+[.]webp$'))
  expect(objectPath).toBe('/storage/v1/object/avatars/' + patch.avatar)
})

test('Модератор проверяет отзывы без доступа к заявкам', async ({ page }) => {
  await asRole(page, 'moderator')
  const feedback = {
    id: 'review',
    rating: 4,
    body: 'Тестовый отзыв',
    user_id: 'student',
    status: 'pending',
  }
  await page.route('**/rest/v1/feedback*', (r) => r.fulfill({ json: [feedback] }))
  let action
  await page.route('**/rest/v1/rpc/review_action*', (r) => {
    action = r.request().postDataJSON()
    return r.fulfill({ status: 204 })
  })
  await page.goto('/admin?tab=applications')
  await expect(page.getByText('Тестовый отзыв')).toBeVisible()
  await expect(page.locator('aside').getByText('Заявки')).toHaveCount(0)
  await page.getByRole('button', { name: 'Опубликовать' }).click()
  await expect.poll(() => action?.decision).toBe('published')
})

test('Ошибки Auth, повторное письмо и видимость пароля', async ({ page }) => {
  await page.clock.install()
  await page.goto('/auth?mode=signup')
  await page.getByLabel('Электронная почта').fill(user.email)
  const password = page.getByLabel('Пароль', { exact: true })
  await password.fill('Local-only-1')
  await page.getByText('Показать пароль').click()
  await expect(password).toHaveAttribute('type', 'text')
  await page.route(
    '**/api/otp',
    (r) =>
      r.fulfill({
        status: 429,
        json: { code: 429, error_code: 'over_email_send_rate_limit', msg: 'rate limit' },
      }),
    { times: 1 },
  )
  await page.locator('form .primary').click()
  await expect(page.getByText(/Слишком много попыток/)).toBeVisible()
  await expect(page.getByText(/проверьте почту и папку/)).toHaveCount(0)
  await page.locator('form .primary').click()
  const resend = page.getByText(/Отправить письмо повторно/)
  await expect(resend).toBeDisabled()
  await page.clock.fastForward(61000)
  await resend.click()
  await expect(page.getByText(/Проверьте почту\./)).toBeVisible()
})

test('Код из письма проверяется Auth, открывает исходный маршрут и сохраняет сессию', async ({ page }) => {
  let sent
  await page.route('**/api/otp', r => {
    sent = r.request().postDataJSON().email
    return r.fulfill({json:{sent:true}})
  })
  let checked
  await page.route('**/api/otp', r => {
    const body = r.request().postDataJSON()
    if(body.action!=='verify')return r.fallback()
    checked = [body.action, body.email]
    return body.token === '012345' ? r.fulfill({json:session}) :
      r.fulfill({status:403,json:{code:'otp_expired',msg:'expired'}})
  })
  await page.goto('/suggest')
  await expect(page.getByText('Вход по коду')).toBeVisible()
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.getByText('Получить код').click()
  const input = page.getByLabel('Код из письма')
  await input.fill('00000')
  await expect(page.getByText('Подтвердить код')).toBeDisabled()
  await input.press('0')
  expect(sent).toBe(user.email)
  await expect(page.getByText(/Отправить письмо повторно/)).toBeDisabled()
  await page.getByText('Подтвердить код').click()
  await expect(page.getByRole('alert')).toContainText('Код неверен')
  await input.evaluate(el=>{
    const clipboardData=new DataTransfer()
    clipboardData.setData('text','012 345')
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true}))
  })
  await page.getByText('Подтвердить код').click()
  await expect(page).toHaveURL(/\/suggest$/)
  expect(checked).toEqual(['verify',user.email])
  await page.reload()
  await expect(page.locator('main h1').first()).toBeVisible()
  await expect(page).toHaveURL(/\/suggest$/)
})

test('Прямая ссылка на центр, возврат к фильтру, системная тема и сохранение выбора', async ({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.name))
  await page.emulateMedia({colorScheme:'dark'})
  await page.goto('/centers')
  await expect(page.locator('html')).toHaveClass('night')
  const name=data.centers[0].name
  const input=page.locator('.centers-page input')
  await input.fill(name)
  await page.locator('.school-card .center-name').first().click()
  await expect(page.locator('.brand-banner')).toBeVisible()
  await page.reload()
  await expect(page.locator('.detail h1').first()).toBeVisible()
  await page.goBack()
  await expect(input).toHaveValue(name)
  await page.locator('.site-head nav button[aria-label]').click()
  await expect(page.locator('html')).not.toHaveClass('night')
  await page.reload()
  await expect(page.locator('html')).not.toHaveClass('night')
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  await expect(page.locator('h1').first()).toBeVisible()
  await expect(page.locator('.opening')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('Карточка переходит в просмотр без конфликтов имён и открывает страницу центра', async ({page})=>{
  await page.addInitScript(()=>{
    if (!document.startViewTransition) return
    const start=document.startViewTransition.bind(document)
    window.transitions=[]
    document.startViewTransition=(...args)=>{
      const transition=start(...args)
      transition.ready.then(()=>window.transitions.push('ready'),e=>window.transitions.push(e.name))
      return transition
    }
  })
  await page.goto('/')
  await page.getByRole('button',{name:'Подробнее',exact:true}).first().click()
  const dialog=page.locator('.course-preview')
  await expect(dialog).toBeVisible()
  const supported=await page.evaluate(()=>Boolean(window.transitions))
  if(supported)await expect.poll(()=>page.evaluate(()=>window.transitions)).toEqual(['ready'])
  await dialog.locator('h2 a').click()
  await expect(page.locator('.brand-banner')).toBeVisible()
  if(supported)await expect.poll(()=>page.evaluate(()=>window.transitions)).toEqual(['ready','ready'])
  await page.goBack()
  await expect(page.locator('article.course').first()).toBeVisible()
})

test('Email OTP double submit, immediate retry after 503 and independent resend timer',async({page})=>{
  const calls=[]
  await page.clock.install()
  await page.route('**/api/otp',async r=>{
    calls.push(r.request().postDataJSON().action)
    if(calls.length===1)return r.fulfill({status:503,json:{code:'otp_unavailable'}})
    if(calls.length===2)return r.fulfill({json:{sent:true}})
    return r.fulfill({status:429,headers:{'Retry-After':'12'},json:{code:'rate_limit'}})
  })
  await page.goto('/auth')
  await page.getByLabel('Электронная почта').fill(user.email)
  const send=page.getByText('Получить код')
  await send.evaluate(button=>{button.form.requestSubmit();button.form.requestSubmit()})
  await expect(page.getByRole('alert')).toBeVisible()
  expect(calls).toEqual(['send'])
  await send.click()
  const input=page.getByLabel('Код из письма')
  await input.fill('012345')
  await page.clock.fastForward(61000)
  const resend=page.getByText(/Отправить письмо повторно/)
  await resend.click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(resend).toBeDisabled()
  await expect(page.getByText('Подтвердить код')).toBeEnabled()
  expect(calls).toEqual(['send','send','resend'])
})
test('Email OTP registration, cooldown, invalid code and session',async({page})=>{
  const sent=[]
  await page.clock.install()
  await page.route('**/api/otp',r=>{
    const body=r.request().postDataJSON()
    sent.push([body.email,body.action,new URL(r.request().url()).searchParams.has('redirect_to')])
    return r.fulfill({json:{sent:true}})
  })
  await page.route('**/api/otp',r=>{
    const body=r.request().postDataJSON()
    if(body.action!=='verify')return r.fallback()
    return body.token==='102345'?r.fulfill({json:session}):
      r.fulfill({status:403,json:{code:'otp_invalid',msg:'invalid'}})
  })
  await page.goto('/auth?mode=register')
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.getByText('Получить код').click()
  const input=page.getByLabel('Код из письма')
  await input.fill('123456')
  await input.press('Backspace')
  await expect(page.getByText('Подтвердить код')).toBeDisabled()
  await input.press('7')
  await page.getByText('Подтвердить код').click()
  await expect(page.getByRole('alert')).toContainText('Неверный код')
  const resend=page.getByText(/Отправить письмо повторно/)
  await expect(resend).toBeDisabled()
  await page.clock.fastForward(61000)
  await resend.click()
  await expect(input).toHaveValue('')
  expect(sent).toEqual([[user.email,'send',false],[user.email,'resend',false]])
  await input.fill('102345')
  await page.getByText('Подтвердить код').click()
  await expect(page).toHaveURL(/\/profile$/)
  await page.reload()
  await expect(page.getByRole('heading',{name:'Мой профиль'})).toBeVisible()
  await page.getByText('Выйти',{exact:true}).click()
  await expect(page).toHaveURL(/\/$/)
})

test('Registan and Cambridge branding across navigation and themes',async({page})=>{
  const names=['Registon','Cambridge Learning Center']
  const centers=names.map((name,i)=>({...data.centers[i],name,logo:null,translations:{},branches:[]}))
  const courses=data.courses.map(c=>{
    const center=centers.find(row=>row.id===c.center_id)
    return center?{...c,centers:{...c.centers,name:center.name,logo:null,translations:{}}}:c
  })
  await page.route('**/rest/v1/courses**',r=>r.fulfill({json:courses}))
  await page.route('**/rest/v1/centers**',r=>r.fulfill({json:centers}))
  for(const theme of ['light','dark']){
    await page.emulateMedia({colorScheme:theme})
    await page.setViewportSize({width:theme==='light'?1280:375,height:850})
    await page.goto('/centers')
    for(const name of names){
      await page.locator('.school-card .center-name').filter({hasText:name}).click()
      const banner=page.locator('.brand-banner')
      await expect(banner.locator('h1')).toHaveText(name)
      await expect.poll(()=>banner.locator('img').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0)
      await expect(banner.locator('img')).toHaveCSS('object-fit','contain')
      if(name==='Registon'){
        await expect(banner.locator('img')).toHaveAttribute('src','/brands/rgn.uz.png')
        await page.reload()
        await expect(banner.locator('h1')).toHaveText(name)
        await expect(banner.locator('.brand-title')).toHaveCSS('opacity','1')
        await banner.locator('img').evaluate(img=>img.decode())
        await page.screenshot({animations:'disabled',path:'screenshots/redesign/registon-'+theme+'.png'})
      }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
      await page.goBack()
      await page.goForward()
      await expect(banner.locator('h1')).toHaveText(name)
      await page.goBack()
    }
  }
})

test('Browser decodes every local catalog logo',async({page})=>{
  await page.goto('/centers')
  const broken=await page.evaluate(async paths=>{
    const failures=[]
    await Promise.all(paths.map(async path=>{
      const logo=new Image()
      logo.src=path
      try{await logo.decode()}catch{failures.push(path)}
    }))
    return failures
  },Object.values(brands).map(b=>b.logo).filter(Boolean))
  expect(broken).toEqual([])
})

test('Unconfirmed password login opens email verification after resend',async({page})=>{
  await page.route('**/auth/v1/token**',r=>r.fulfill({status:400,json:{error_code:'email_not_confirmed',msg:'Email not confirmed'}}))
  await page.route('**/api/otp',r=>r.fulfill({json:{sent:true}}))
  await page.goto('/auth?mode=login')
  await page.getByLabel('Электронная почта').fill(user.email)
  await page.getByLabel('Пароль',{exact:true}).fill('Local-only-1')
  await page.locator('form .primary').click()
  await page.getByText('Отправить письмо повторно').click()
  const otp=page.getByLabel('Код из письма')
  await expect(otp).toBeVisible()
  await otp.fill('123456')
  await otp.evaluate(el=>{
    const clipboardData=new DataTransfer()
    clipboardData.setData('text','12345678')
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true}))
  })
  await expect(otp).toHaveValue('')
  await expect(page.getByText('Подтвердить код')).toBeDisabled()
  await expect(page).toHaveURL(/mode=login/)
})
