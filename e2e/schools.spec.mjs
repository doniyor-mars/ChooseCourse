import {test,expect} from './offline.mjs'
import {catalogData} from './catalog-data.mjs'

test.beforeEach(async ({page})=>{
  const {data}=catalogData()
  await page.route('**/rest/v1/**',route=>{
    const rows=data[new URL(route.request().url()).pathname.split('/').pop()]||[]
    return route.fulfill({json:rows,headers:{
      'access-control-expose-headers':'Content-Range',
      'content-range':(rows.length?'0-'+(rows.length-1):'*')+'/'+rows.length,
    }})
  })
})

test('Школы по району и номеру на узком экране',async({page})=>{
  await page.setViewportSize({width:320,height:680})
  await page.goto('/centers?view=schools')
  const registry=page.locator('.registry')
  await expect(registry.getByRole('status')).toContainText('9977')
  await registry.locator('select').last().selectOption('21')
  await registry.getByRole('searchbox').fill('Школа №1')
  await expect(registry.locator('article')).toHaveCount(1)
  await expect(registry.locator('article')).toContainText('Amudaryo')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await registry.getByRole('link',{name:'Сбросить'}).click()
  await registry.getByText('Далее').click()
  await expect(page).toHaveURL(/page=2/)
})
test('Без движения заставка пропускается',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  await expect(page.locator('.finder')).toBeVisible()
  await expect(page.locator('.opening')).toHaveCount(0)
})
