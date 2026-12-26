import { test as base, expect } from '@playwright/test'
import { env } from 'node:process'
import { existsSync, statSync } from 'node:fs'
import { resolve, sep } from 'node:path'

export { expect }
export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    if (env.CC_OFFLINE) {
      const root = resolve('dist')
      await page.route('**/*', (route) => {
        const url = new URL(route.request().url())
        if (url.origin !== baseURL) return route.abort()
        const file = resolve(root, '.' + decodeURIComponent(url.pathname))
        if (file !== root && !file.startsWith(root + sep)) return route.abort()
        return route.fulfill({
          path: existsSync(file) && statSync(file).isFile() ? file : resolve(root, 'index.html'),
        })
      })
    }
    await use(page)
  },
})
