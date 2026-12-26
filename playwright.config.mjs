import { defineConfig } from '@playwright/test'
import { env } from 'node:process'
import { existsSync } from 'node:fs'
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/catalog-data.mjs',
  workers: 1,
  timeout: 45000,
  use: {
    locale: 'ru-RU',
    actionTimeout: 6000,
    baseURL: 'http://127.0.0.1:4179',
    launchOptions: existsSync(edge) ? { executablePath: edge } : {},
  },
  webServer: env.CC_OFFLINE
    ? undefined
    : {
        command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4179 --strictPort',
        port: 4179,
      },
})
