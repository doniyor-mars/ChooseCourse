import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isLocalhostOrigin,
  resolveAuthOrigin,
} from '../src/lib/appUrl.js'

test('Разработка никогда не подставляет localhost в ссылки письма', () => {
  const origin = resolveAuthOrigin({ dev: true, appUrl: 'http://192.168.1.13:5173', origin: 'http://localhost:5173' })
  assert.equal(origin, 'http://192.168.1.13:5173')
  assert.equal(isLocalhostOrigin(origin), false)
  assert.equal(new URL('/auth/confirm', origin).href, 'http://192.168.1.13:5173/auth/confirm')
})

test('Разработка без VITE_APP_URL использует актуальный LAN IP', () => {
  assert.equal(resolveAuthOrigin({ dev: true, origin: 'http://localhost:5173' }), '')
  assert.equal(resolveAuthOrigin({ dev: true, origin: 'http://192.168.1.13:5173' }), 'http://192.168.1.13:5173')
})

test('Production игнорирует LAN IP и localhost', () => {
  for (const bad of ['http://localhost:5173', 'http://192.168.1.13:5173', 'http://10.0.0.2:5173']) {
    const origin = resolveAuthOrigin({ dev: false, appUrl: bad, siteUrl: bad, origin: bad })
    assert.equal(origin, '', `private origin leaked: ${bad}`)
  }
  assert.equal(
    resolveAuthOrigin({ dev: false, siteUrl: 'https://choosecourse.uz', origin: 'http://localhost:4179' }),
    'https://choosecourse.uz',
  )
  assert.equal(
    resolveAuthOrigin({ dev: false, origin: 'https://app.choosecourse.uz', siteUrl: 'https://192.168.1.13:5173' }),
    'https://app.choosecourse.uz',
  )
})

test('Production refuses IPv6 loopback, private addresses and local domains',()=>{
  for(const siteUrl of ['https://[::1]','https://[::]','https://[fd00::abcd]','https://[fea0::5]','https://app.localhost','https://test.local']){
    assert.equal(resolveAuthOrigin({dev:false,siteUrl}),'')
  }
})
