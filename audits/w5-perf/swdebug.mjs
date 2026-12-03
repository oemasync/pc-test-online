// W5 perf audit: why does registering /sw-new.js fail? Fetch it the way the
// browser's service-worker fetch does and dump the exact bytes + headers.
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const PORT = Number(process.env.PERF_PORT ?? 4204)
const BASE = `http://127.0.0.1:${PORT}`

const browser = await chromium.launch()
const ctx = await browser.newContext()
const page = await ctx.newPage()
page.on('console', (m) => console.log(`[console.${m.type()}]`, m.text()))
page.on('pageerror', (e) => console.log('[pageerror]', e.message))
page.on('requestfailed', (r) => console.log('[requestfailed]', r.url(), r.failure()?.errorText))
await page.goto(`${BASE}/`)
await page.evaluate(() => navigator.serviceWorker.ready)

// 1. plain fetch
const plain = await page.evaluate(async () => {
  const r = await fetch('/sw-new.js', { cache: 'no-store' })
  const t = await r.text()
  return { status: r.status, type: r.headers.get('content-type'), len: t.length, head: t.slice(0, 80), tail: t.slice(-80) }
})
console.log('plain fetch:', JSON.stringify(plain, null, 1))

// 2. service-worker "fetch" of the script through the SW itself
const viaSw = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.ready
  const sw = reg.active
  const chan = new MessageChannel()
  const p = new Promise((res) => (chan.port1.onmessage = (e) => res(e.data)))
  sw.postMessage({ type: 'PROBE_FETCH', url: '/sw-new.js' }, [chan.port2])
  const r = await Promise.race([p, new Promise((res) => setTimeout(() => res({ timeout: true }), 5000))])
  return r
})
console.log('via sw:', JSON.stringify(viaSw))

// 3. register with updateViaCache none and report the error body
const regRes = await page.evaluate(async () => {
  try {
    const r = await navigator.serviceWorker.register('/sw-new.js', { scope: '/', updateViaCache: 'none' })
    return { ok: true, scope: r.scope, state: r.active?.state ?? r.installing?.state }
  } catch (e) {
    return { ok: false, name: e.name, message: e.message }
  }
})
console.log('register:', JSON.stringify(regRes, null, 1))

// 4. does the file exist on disk and does node see the same bytes?
const disk = fs.readFileSync(path.join(ROOT, 'dist', 'sw-new.js'), 'utf8')
console.log('disk bytes:', disk.length, 'head:', JSON.stringify(disk.slice(0, 60)))
console.log('disk has skipWaiting:', disk.includes('skipWaiting'))
// 5. is the browser holding a cached 404 for /sw-new.js? (it was requested
//    before the file existed, and the server's 404 has no cache headers)
const cdp = await ctx.newCDPSession(page)
await cdp.send('Network.enable')
const cache = await cdp.send('Network.getResponseBodyForInterception').catch(() => null)
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
const afterDisable = await page.evaluate(async () => {
  const r = await fetch('/sw-new.js', { cache: 'reload' })
  return { status: r.status, len: (await r.text()).length }
})
console.log('after cache disable:', JSON.stringify(afterDisable), 'intercept:', cache)

// 6. register again now that the cache is bypassed
const reg2 = await page.evaluate(async () => {
  const before = await caches.keys()
  try {
    await navigator.serviceWorker.register('/sw-new.js', { scope: '/', updateViaCache: 'none' })
    await navigator.serviceWorker.ready
  } catch (e) {
    return { ok: false, message: e.message.split('\n')[0] }
  }
  for (let i = 0; i < 40; i++) {
    const keys = await caches.keys()
    if (!keys.includes('pc-test-online-precache-0000stale')) return { ok: true, before, after: keys }
    await new Promise((r) => setTimeout(r, 500))
  }
  return { ok: true, before, after: await caches.keys(), timeout: true }
})
console.log('register2:', JSON.stringify(reg2, null, 1))
await browser.close()