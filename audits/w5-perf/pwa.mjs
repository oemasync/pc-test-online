// W5 perf audit: PWA / offline behaviour.
//   1. manifest fetch + validation (name, icons, sizes, purpose, start_url, scope)
//   2. service worker registration, build id, cache names, takeover
//   3. offline load of / and EVERY module after one online visit
//   4. cache versioning across a simulated new deploy
//   5. CSP compatibility: a worker script under the shipped policy
// Usage: node audits/w5-perf/pwa.mjs
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const PORT = Number(process.env.PERF_PORT ?? 4204)
const BASE = `http://127.0.0.1:${PORT}`
const ids = fs
  .readdirSync(path.join(ROOT, 'src', 'tests'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(ROOT, 'src', 'tests', d.name, 'index.ts')))
  .map((d) => d.name)
  .sort()

const out = { manifest: null, sw: null, offline: [], deploy: null, csp: null }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await chromium.launch()

// ---------- 1. manifest ----------
{
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  const res = await page.goto(`${BASE}/manifest.webmanifest`)
  const body = await res.text()
  const m = JSON.parse(body)
  const iconChecks = []
  for (const icon of m.icons ?? []) {
    const r = await page.request.get(`${BASE}${icon.src}`)
    const buf = await r.body()
    iconChecks.push({
      src: icon.src,
      sizes: icon.sizes,
      purpose: icon.purpose,
      type: icon.type,
      status: r.status(),
      contentType: r.headers()['content-type'],
      bytes: buf.length,
      isPng: buf[0] === 0x89 && buf[1] === 0x50,
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
    })
  }
  out.manifest = {
    status: res.status(),
    contentType: res.headers()['content-type'],
    cacheControl: res.headers()['cache-control'],
    json: m,
    iconChecks,
    hasStartUrl: typeof m.start_url === 'string' && m.start_url.length > 0,
    hasScope: typeof m.scope === 'string',
    displayStandalone: m.display === 'standalone',
  }
  await ctx.close()
}

// ---------- 2/3. service worker + offline ----------
// Each phase gets its OWN port so the browser's HTTP cache (which has no
// revalidation for a 404) cannot poison a later phase: /sw-new.js is requested
// only after it exists on disk.
async function swPhase(port) {
  const base = `http://127.0.0.1:${port}`
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  const consoleErrors = []
  page.on('console', (m2) => m2.type() === 'error' && consoleErrors.push(m2.text()))
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`))
  await page.goto(`${base}/`)
  const reg = await page.evaluate(async () => {
    const r = await navigator.serviceWorker.register('/sw.js')
    await navigator.serviceWorker.ready
    return { scope: r.scope, script: r.active?.scriptURL, state: r.active?.state }
  })
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 20000 })
  const cachesInfo = await page.evaluate(async () => {
    const names = await caches.keys()
    const res = {}
    for (const n of names) {
      const c = await caches.open(n)
      res[n] = (await c.keys()).length
    }
    return res
  })
  const swSource = await page.evaluate(async () => (await fetch('/sw.js', { cache: 'no-store' })).text())
  const sw = {
    reg,
    caches: cachesInfo,
    buildIdInSource: /pc-test-online-(precache|runtime)-([0-9a-f]{8})/.exec(swSource)?.[2] ?? null,
    hasPlaceholderLeft: /__BUILD_VERSION__|__PRECACHE_MANIFEST__/.test(swSource),
    sourceBytes: swSource.length,
    sourceGzip: zlib.gzipSync(Buffer.from(swSource)).length,
  }

  // warm each module once, online
  for (const id of ids) {
    await page.goto(`${base}/test/${id}`)
    await page.locator('h1').first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {})
  }
  const runtimeCount = await page.evaluate(async () => {
    const names = await caches.keys()
    const out2 = {}
    for (const n of names) {
      const c = await caches.open(n)
      out2[n] = (await c.keys()).length
    }
    return out2
  })

  // go offline and load / plus every module
  await ctx.setOffline(true)
  const offline = []
  const targets = ['/', ...ids.map((i) => `/test/${i}`), '/report', '/kit']
  for (const t of targets) {
    const errs = []
    const p2 = await ctx.newPage()
    p2.on('pageerror', (e) => errs.push(e.message))
    p2.on('console', (m2) => m2.type() === 'error' && errs.push(m2.text()))
    let status = 'n/a'
    let ok = false
    let detail = ''
    try {
      const r = await p2.goto(`${base}${t}`, { waitUntil: 'domcontentloaded', timeout: 20000 })
      status = r ? r.status() : 'no-response'
      await p2.locator('h1').first().waitFor({ state: 'visible', timeout: 12000 })
      const appHtml = await p2.locator('#app').innerHTML()
      ok = appHtml.length > 40
      detail = `${appHtml.length} chars`
    } catch (e) {
      detail = e.message.split('\n')[0]
    }
    offline.push({ target: t, status, ok, detail, errors: errs.slice(0, 2) })
    await p2.close()
  }
  await ctx.setOffline(false)
  return { sw, offline, runtimeCount, consoleErrors, page, ctx, base }
}

const phase = await swPhase(PORT)
out.sw = phase.sw
out.sw.runtimeCacheCounts = phase.runtimeCount
out.sw.consoleErrors = phase.consoleErrors.slice(0, 5)
out.offline = phase.offline
const page = phase.page

// ---------- 4. deploy / cache versioning (fresh origin: no cached 404) ----------
{
  const ctx2 = await browser.newContext()
  const p3 = await ctx2.newPage()
  const deployPort = PORT + 1
  const dbase = `http://127.0.0.1:${deployPort}`
  await p3.goto(`${dbase}/`)
  const firstBuild = await p3.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js')
    await navigator.serviceWorker.ready
    const names = await caches.keys()
    return names.find((n) => n.includes('precache-'))?.split('precache-')[1]
  })
  await p3.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 20000 })
  await p3.evaluate(async () => {
    const d = await caches.open('pc-test-online-precache-0000stale')
    await d.put('/index.html', new Response('old build'))
  })
  const served = await p3.evaluate(async () => (await fetch('/sw.js', { cache: 'reload' })).text())
  const bumped = served.replace(
    new RegExp(`pc-test-online-(precache|runtime)-${firstBuild}`, 'g'),
    (_m, kind) => `pc-test-online-${kind}-deadbeef`,
  )
  fs.writeFileSync(path.join(ROOT, 'dist', 'sw-new.js'), `${bumped}\nself.skipWaiting()\n`)
  // The static server reads from disk per request; poll until the new script is
  // fetchable so register() never sees the pre-write 404.
  for (let i = 0; i < 40; i++) {
    const r = await p3.request.get(`${dbase}/sw-new.js`).catch(() => null)
    if (r && r.ok() && (await r.text()).includes('deadbeef')) break
    await sleep(250)
  }
  let regErr = null
  let after = []
  try {
    await p3.evaluate(async () => {
      await navigator.serviceWorker.register('/sw-new.js', { scope: '/', updateViaCache: 'none' })
      await navigator.serviceWorker.ready
    })
    for (let i = 0; i < 40; i++) {
      after = await p3.evaluate(() => caches.keys())
      if (!after.includes('pc-test-online-precache-0000stale')) break
      await sleep(500)
    }
  } catch (e) {
    regErr = e.message.split('\n')[0]
    after = await p3.evaluate(() => caches.keys())
  }
  out.deploy = {
    port: deployPort,
    firstBuild,
    registerError: regErr,
    decoySeeded: true,
    cachesAfter: after,
    staleGone: !after.includes('pc-test-online-precache-0000stale'),
    oldPrecacheGone: !after.includes(`pc-test-online-precache-${firstBuild}`),
    onlyNewPrecache: after.filter((k) => k.includes('precache-')),
  }
  await ctx2.close()
}

// ---------- 5. CSP compatibility ----------
{
  const cdpPage = phase.page
  const cspHeader = (await cdpPage.request.get(`${BASE}/`)).headers()['content-security-policy']
  const swFetch = await cdpPage.evaluate(async () => {
    const r = await fetch('/sw.js')
    return { ok: r.ok, type: r.headers.get('content-type'), url: r.url }
  })
  out.csp = {
    header: cspHeader,
    workerSrc: /worker-src[^;]*/.exec(cspHeader ?? '')?.[0] ?? null,
    allowsSelf: /worker-src[^;]*'self'/.test(cspHeader ?? ''),
    allowsBlob: /worker-src[^;]*blob:/.test(cspHeader ?? ''),
    swFetch,
  }
}
await phase.ctx.close()

await browser.close()
fs.writeFileSync(path.join(__dirname, 'pwa.json'), JSON.stringify(out, null, 2))
console.log(JSON.stringify(out, null, 2))