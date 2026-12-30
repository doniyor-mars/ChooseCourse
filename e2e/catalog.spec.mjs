async function openFilters(page) {
  await page.getByRole('button',{name:'Показать фильтры'}).click()
  await expect(page.locator('.filter-sheet')).toBeVisible()
}
async function applyFilters(page) {
  await page.locator('.filter-sheet footer button').click()
  await expect(page.locator('.filter-sheet')).toHaveCount(0)
}
import { test, expect } from './offline.mjs'
import { catalogData } from './catalog-data.mjs'
let data
test.beforeAll(() => {
  data = catalogData().data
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
})
test('Восемь курсов и фильтры', async ({ page }) => {
  await page.goto('/')
  const cards = page.locator('article h3')
  const choose = (label, value) =>
    page.getByRole('combobox', { name: label, exact: true }).selectOption(value)
  const reset = () => page.getByText('Сбросить всё', { exact: true }).click()
  await expect(cards).toHaveCount(8)
  await expect(cards.last()).toHaveText('English online')
  await openFilters(page)
  await choose('Район', { label: 'Чиланзар' })
  await expect(cards).toHaveText(['General English', 'IELTS 6.5'])
  await reset()
  await page.getByLabel('Цена от').fill('300000')
  await page.getByLabel('Цена до').fill('600000')
  await expect(cards).toHaveText([
    'Подготовка к школе',
    'Английский для детей',
    'General English',
    'English online',
  ])
  await page.getByLabel('Цена до').fill('1')
  await expect(page.getByText(/должна быть/)).toBeVisible()
  await reset()
  await choose('Формат', 'online')
  await expect(cards).toHaveText(['Frontend', 'English online'])
  await reset()
  await applyFilters(page)
  await choose('Сортировка', 'cheap')
  await expect(cards.first()).toHaveText('English online')
  await choose('Сортировка', 'expensive')
  await expect(cards.first()).toHaveText('Категория B')
  await openFilters(page)
  await choose('Категория', { label: 'Языки' })
  await expect(cards).toHaveCount(4)
  await choose('Категория', { label: '— Английский' })
  await choose('Возраст', 'adults')
  await choose('Рейтинг', '4.5')
  await expect(cards).toHaveCount(2)
  await applyFilters(page)
  await page.getByLabel('Поиск по каталогу').fill('ielts')
  await expect(cards).toHaveText(['IELTS 6.5'])
  await openFilters(page)
  await reset()
  await expect(cards).toHaveCount(8)
})
test('Карта, точки, геолокация и карточка', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 41.276, longitude: 69.205 })
  await page.route('https://maps.geoapify.com/**', (r) =>
    r.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
    }),
  )
  await page.goto('/')
  await page.getByText('Моё местоположение', { exact: true }).click()
  await expect(page.getByText('Местоположение определено')).toBeVisible()
  await page.getByLabel('Сортировка').selectOption('near')
  await expect(page.locator('article h3').first()).toHaveText('General English')
  await page.getByRole('button', { name: 'Карта', exact: true }).click()
  await expect(page.locator('.pin')).toHaveCount(4)
  await page.locator('.pin').first().click()
  const modes = []
  await page.route('**/v1/routing?**', (r) => {
    const mode = new URL(r.request().url()).searchParams.get('mode')
    modes.push(mode)
    if (mode === 'transit') return r.fulfill({ status: 429 })
    return r.fulfill({
      json: {
        features: [
          {
            geometry: {
              type: 'MultiLineString',
              coordinates: [
                [
                  [69.205, 41.276],
                  [69.23, 41.32],
                ],
              ],
            },
            properties: { distance: 2200, time: mode === 'walk' ? 1800 : 600 },
          },
        ],
      },
    })
  })
  await page.getByText('Построить маршрут').click()
  await expect(page.getByText(/около 30 мин/)).toBeVisible()
  await page.getByLabel('Способ передвижения').selectOption('drive')
  await expect(page.getByText(/около 10 мин/)).toBeVisible()
  await page.getByLabel('Способ передвижения').selectOption('transit')
  await expect(page.getByText(/Лимит Geoapify/)).toBeVisible()
  expect(modes).toEqual(['walk', 'drive', 'transit'])
  await page.getByText('Очистить маршрут').click()
  await page.locator('.sheet').getByText('Подробнее').click()
  const details = page.getByRole('dialog')
  await expect(details).toBeVisible()
  await details.getByRole('button', { name: 'Закрыть', exact: true }).click()
  await page.getByText('Указать точку').click()
  await page.locator('.leaflet-container').click({ position: { x: 90, y: 110 } })
  await page.getByText('К списку').click()
  await expect(page.getByText('Точка выбрана вручную')).toBeVisible()
})
test('История, URL, мобильные фильтры и размеры', async ({ page }) => {
  await page.goto('/')
  const cards = page.locator('article')
  await expect(cards).toHaveCount(8)
  for (const width of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 })
    if(width===320){await openFilters(page);await applyFilters(page)}
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      String(width),
    ).toBeLessThanOrEqual(width)
  }
  await page.getByLabel('Поиск по каталогу').fill('English')
  await page.getByText('Найти', { exact: true }).click()
  await expect(page).toHaveURL(/search=English/)
  await openFilters(page)
  await page.getByRole('combobox', { name: 'Формат' }).selectOption('online')
  await expect(cards).toHaveCount(1)
  await applyFilters(page)
  await page.goBack()
  // English совпадает также с названием центра English Hub у курса IELTS.
  await expect(cards.locator('h3')).toHaveText([
    'General English',
    'English online',
    'Английский для детей',
    'IELTS 6.5',
  ])
  await page.goForward()
  await expect(cards).toHaveCount(1)
  await page.reload()
  await expect(cards).toHaveCount(1)
  await page.getByText('История поиска (1)').click()
  await page.getByText(/English · Ташкент/).click()
  await expect(cards.locator('h3')).toHaveText([
    'General English',
    'English online',
    'Английский для детей',
    'IELTS 6.5',
  ])
  await page.getByText('Очистить историю').click()
  await expect(page.getByText('История поиска (0)')).toBeVisible()
})
test('Нет доступа к геолокации, город, история и только один POST', async ({ page }) => {
  const writes = []
  await page.route('**/rest/v1/search_log*', (r) => {
    writes.push(r.request().postDataJSON())
    return r.fulfill({ status: 201 })
  })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: (_, reject) => reject({ code: 1 }) },
    })
  })
  await page.goto('/')
  await page.getByText('Моё местоположение', { exact: true }).click()
  await expect(page.getByText(/запрещён/)).toBeVisible()
  await openFilters(page)
  await page.getByRole('combobox', { name: 'Район', exact: true }).selectOption({ label: 'Чиланзар' })
  await applyFilters(page)
  await page.locator('.city summary').click()
  await page.getByRole('button', { name: 'Все города' }).click()
  await page.reload()
  await expect(page.locator('.city summary')).toContainText('Все города')
  await openFilters(page)
  await expect(page.getByRole('combobox', { name: 'Район', exact: true })).toHaveValue('')
  await applyFilters(page)
  const search = page.getByLabel('Поиск по каталогу')
  await search.fill('eng')
  await search.fill('test miss')
  await expect(page.getByText('Ничего не найдено')).toBeVisible()
  expect(writes).toHaveLength(0)
  await page.getByText('Найти', { exact: true }).click()
  await page.getByText('Найти', { exact: true }).click()
  await expect.poll(() => writes).toEqual([{ query: 'test miss', results_count: 0 }])
  await page.getByText('История поиска (1)').click()
  await page.getByLabel('Удалить test miss').click()
  await expect(page.getByText('История поиска (0)')).toBeVisible()
})

test('Медленный ответ, сбой, повтор и пустая база', async ({ page }) => {
  let count = 0
  await page.route('**/rest/v1/courses*', async (route) => {
    count++
    if (count <= 2) {
      await new Promise((resolve) => setTimeout(resolve, 400))
      return route.fulfill({ status: 503, json: { message: 'down' } })
    }
    return route.fulfill({ json: [], headers: { 'content-range': '*/0' } })
  })
  await page.goto('/')
  await expect(page.getByText(/Загружаем курсы/)).toBeVisible()
  await expect(page.getByText('Попробовать снова')).toBeVisible({ timeout: 10000 })
  await page.getByText('Попробовать снова').click()
  await expect(page.getByText('Пока нет доступных курсов')).toBeVisible()
})

test('Большая выдача и фильтрация до пагинации', async ({ page }) => {
  const rows = Array.from({ length: 501 }, (_, i) => ({
    ...data.courses[0],
    id: String(i),
    title: 'Курс ' + i,
    price_min: 501 - i,
  }))
  await page.route('**/rest/v1/courses*', (route) => {
    const offset = Number(new URL(route.request().url()).searchParams.get('offset'))
    return route.fulfill({
      json: rows.slice(offset, offset + 500),
      headers: { 'content-range': offset + '-' + Math.min(offset + 499, 500) + '/501' },
    })
  })
  await page.goto('/')
  await expect(page.locator('article')).toHaveCount(12)
  await page.getByText('Показать ещё').click()
  await expect(page.locator('article')).toHaveCount(24)
  await page.getByLabel('Сортировка').selectOption('cheap')
  await expect(page.locator('article h3').first()).toHaveText('Курс 500')
  await page.getByLabel('Поиск по каталогу').fill('Курс 500')
  await expect(page.locator('article')).toHaveCount(1)
})

test('Мобильная карта, отказ сервиса и возвращение к списку', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.route('https://maps.geoapify.com/**', (r) => r.abort())
  await page.route('**/v1/routing?**', (r) => r.abort())
  await page.goto('/')
  await expect(page.locator('article h3')).toHaveCount(8)
  await page.getByRole('button', { name: 'Показать фильтры', exact: true }).click()
  await page.getByRole('dialog').getByText('Выбрать на карте').click()
  await page.locator('.leaflet-container').click({ position: { x: 95, y: 120 } })
  await expect(page.getByText(/Не удалось загрузить карту/)).toBeVisible()
  await page.locator('.pin').first().click()
  await page.getByText('Построить маршрут').click()
  await expect(page.getByText('Нет связи с Geoapify.')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await page.getByText('К списку').click()
  await expect(page.locator('article')).toHaveCount(8)
})

test('Смена города, сброс района, кластер и совместный режим', async ({ page }) => {
  const areas = [...data.districts, { id: 99, name: 'Район', city: 'Тестовый город' }]
  const sample = data.courses[0]
  const b = sample.centers.branches[0]
  const branches = Array.from({ length: 60 }, (_, i) => ({
    ...b,
    id: String(i),
    lat: b.lat + i / 1000000,
    district_id: 99,
    city: 'Тестовый город',
  }))
  const course = { ...sample, id: 'sample', branch_id: null, centers: { ...sample.centers, branches } }
  await page.route('**/rest/v1/districts*', (r) => r.fulfill({ json: areas }))
  await page.route('**/rest/v1/courses*', (r) => r.fulfill({ json: [...data.courses, course] }))
  await page.route('https://maps.geoapify.com/**', (r) => r.abort())
  await page.goto('/')
  const district = page.getByRole('combobox', { name: 'Район', exact: true })
  await openFilters(page)
  await district.selectOption({ label: 'Чиланзар' })
  await applyFilters(page)
  await page.locator('.city summary').click()
  await page.getByLabel('Поиск города').fill('тест')
  await page.getByRole('button', { name: 'Тестовый город' }).click()
  await openFilters(page)
  await expect(district).toHaveValue('')
  await expect(district.locator('option')).toHaveCount(2)
  await applyFilters(page)
  await page.getByText('Список + карта', { exact: true }).click()
  await expect(page.locator('.marker-cluster').first()).toBeVisible()
  await expect(page.locator('article')).toHaveCount(3)
  await openFilters(page)
  await page.getByRole('combobox', { name: 'Формат' }).selectOption('online')
  await expect(page.locator('.marker-cluster')).toHaveCount(0)
  await expect(page.locator('article')).toHaveCount(2)
})
test('Без интернета фильтры работают с загруженным каталогом', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.locator('article')).toHaveCount(8)
  await context.setOffline(true)
  await expect(page.getByText(/Нет интернета/)).toBeVisible()
  await openFilters(page)
  await page.getByRole('combobox', { name: 'Формат' }).selectOption('online')
  await expect(page.locator('article')).toHaveCount(2)
  await context.setOffline(false)
  await expect(page.getByText(/Нет интернета/)).toHaveCount(0)
})

test('Пробелы в UZS и восстановление после ошибки', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('article')).toHaveCount(8)
  await openFilters(page)
  const min = page.getByLabel('Цена от', { exact: true })
  const max = page.getByLabel('Цена до', { exact: true })
  await min.fill('300 000')
  await max.fill('1 000 000')
  await expect(page).toHaveURL(/min=300000.*max=1000000/)
  await min.fill('-1')
  await expect(page.getByRole('alert')).toContainText('целых сумах')
  await min.fill('1500000')
  await expect(page.getByRole('alert')).toContainText('не больше')
  await min.fill('300000')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(min).toHaveValue('300 000')
  await applyFilters(page)
  await page.getByLabel('Поиск по каталогу').fill('Ingliz tili')
  await expect(page.locator('article h3').filter({ hasText: 'General English' })).toBeVisible()
})

test('Все категории открывает подкатегории на телефоне и сохраняет бюджет', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('/?max=1000000')
  await page.getByRole('button', { name: 'Все категории', exact: true }).click()
  const menu = page.getByRole('dialog', { name: 'Все категории' })
  await expect(menu).toBeVisible()
  await menu.getByRole('button', { name: 'Языки › Английский', exact: true }).click()
  await expect(menu).not.toBeVisible()
  await expect(page).toHaveURL(/category=\d+/)
  expect(new URL(page.url()).searchParams.get('max')).toBe('1000000')
  await expect(page.locator('article h3').first()).toBeVisible()
  await page.goBack()
  expect(new URL(page.url()).searchParams.has('category')).toBe(false)
})
test('AI mobile, verified evidence, context and quota fallback', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const course = data.courses.find((c) => c.title === 'Frontend')
  let previous
  await page.route('**/api/assistant', (r) => {
    const body = r.request().postDataJSON()
    if (body.context) {
      previous = body.context
      return r.fulfill({ status: 429, json: { mode: 'quota' } })
    }
    return r.fulfill({
      contentType: 'application/x-ndjson',
      body:
        [
          { filters: { search: 'Frontend', category: '', format: 'online' } },
          { item: { id: course.id, reasons: ['format'], limitations: [] } },
          { done: true },
        ]
          .map((x) => JSON.stringify(x))
          .join('\n') + '\n',
    })
  })
  await page.goto('/ai')
  const ask = async (text) => {
    await page.getByLabel('Сообщение').fill(text)
    await page.getByRole('button', { name: 'Подобрать курсы' }).click()
  }
  await ask('Frontend online')
  await expect(page.getByText(/Формат занятий соответствует запросу/).first()).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await ask('А онлайн?')
  await expect.poll(() => previous?.format).toBe('online')
  expect(previous.text).toBeUndefined()
  await expect(page.getByText(/Лимит Gemini/).first()).toBeVisible()
  await expect(page.locator('article h3').first()).toBeVisible()
})
test('AI comparison keeps the table on mid-stream 429 and supports a new analysis', async ({ page }) => {
  const ids = data.courses.slice(0, 2).map((c) => c.id)
  let calls = 0
  await page.route('**/api/assistant', async (r) => {
    const body = r.request().postDataJSON()
    expect(body.task).toBe('compare')
    const rows = body.ids.map((id) => ({
      item: { id, match: { facts: [], limited: true, score: null }, reasons: [], limitations: [] },
    }))
    const events =
      ++calls === 1
        ? [{ stage: 'fetch' }, { mode: 'quota' }]
        : [
            { stage: 'match' },
            ...rows,
            { done: true, nominations: { price: [], match: [] }, samePeriod: false },
          ]
    return r.fulfill({
      contentType: 'application/x-ndjson',
      body: events.map((e) => JSON.stringify(e)).join('\n') + '\n',
    })
  })
  await page.goto('/compare?ids=' + ids.join(','))
  const trigger = page.getByRole('button', { name: 'Сравнить с AI' })
  await trigger.click()
  await expect(page.getByText(/Лимит Gemini/).first()).toBeVisible()
  await expect(page.locator('table').first()).toBeVisible()
  await trigger.click()
  await expect(page.getByText(/Что повлияло на выбор/)).toBeVisible()
  expect(calls).toBe(2)
})

test('Chat keeps turns on reload and comparison fits narrow screens',async({page})=>{
 const errors=[]
 page.on('pageerror',e=>errors.push(e.name))
 await page.route('**/api/assistant',r=>r.fulfill({status:503,json:{mode:'rules'}}))
 await page.goto('/ai')
 const box=page.locator('textarea')
 await expect(page.locator('.composer .primary')).toBeEnabled()
 await box.fill('Frontend')
 await box.press('Shift+Enter')
 await expect(box).toHaveValue('Frontend\n')
 await box.press('Enter')
 await expect(page.locator('.thread .turn')).toHaveCount(1)
 await box.fill('А онлайн?')
 await box.press('Enter')
 await expect(page.locator('.thread .turn')).toHaveCount(2)
 await page.reload()
 await expect(page.locator('.thread .turn')).toHaveCount(2)
 await page.goto('/compare?ids='+data.courses.slice(0,2).map(c=>c.id).join(','))
 await page.locator('.compare-form input').first().fill('Frontend')
 await expect(page.locator('.gauge')).toHaveCount(2)
 for(const width of [320,360,375,390,430]){
   await page.setViewportSize({width,height:760})
   expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1)
 }
 await page.getByRole('button',{name:'Заменить'}).first().click()
 await page.locator('.compare-picker select').selectOption({index:1})
 await expect(page.locator('.lineup>div')).toHaveCount(2)
 await page.locator('.lineup button[aria-label]').first().click()
 await expect(page.locator('.lineup>div')).toHaveCount(1)
 expect(errors).toEqual([])
})

test('Chat transfers selected courses and preferences without putting goals in the shared URL',async({page})=>{
 const chosen=data.courses.slice(0,3)
 await page.route('**/api/assistant',route=>route.fulfill({json:{filters:{max:'999999999'},rank:chosen.map(c=>({id:c.id,reasons:[],limitations:[]}))}}))
 await page.goto('/ai')
 await expect(page.locator('.composer .primary')).toBeEnabled()
 await page.locator('textarea').fill('Покажи программы')
 await page.locator('textarea').press('Enter')
 const picks=page.locator('.pick-course input')
 await expect(picks).toHaveCount(3)
 await picks.first().uncheck()
 await page.locator('.chat-actions a[href^="/compare"]').click()
 await expect(page.locator('.lineup>div')).toHaveCount(2)
 expect(new URL(page.url()).searchParams.get('ids')).toBe(chosen.slice(1).map(c=>c.id).join(','))
 expect(page.url()).not.toContain('999999999')
 await page.locator('.edit-comparison').click()
 await expect(page.locator('.compare-form input').nth(1)).toHaveValue('999999999')
 await page.locator('.compare-picker input').fill(chosen[0].title)
 await page.locator('.option-preview button').first().click()
 await expect(page.locator('.lineup>div')).toHaveCount(3)
})
