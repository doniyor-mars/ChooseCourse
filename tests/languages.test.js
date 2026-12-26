import test from 'node:test'
import assert from 'node:assert/strict'
import dict from '../src/translations.js'
import { readdirSync, readFileSync } from 'node:fs'
test('RU, UZ и EN для всех статических ключей', () => {
  for (const f of readdirSync('src', { recursive: true }).filter((f) => /\.jsx?$/.test(f))) {
    const text = readFileSync('src/' + f, 'utf8')
    for (const [, key] of text.matchAll(/\btr\(["']([^"']+)["']\)/g)) {
      assert.ok(dict[key.trim()]?.[0] && dict[key.trim()]?.[1], key)
    }
  }
})
