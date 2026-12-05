// Standalone perf measurement: serves dist/ on a private port and reports
// FCP / LCP / CLS / JS transferred / request count for each route at two
// viewports, with optional CPU throttling for the mobile run.
//
// Usage: node scripts/measure-perf.mjs [--port 4291] [--throttle 4] [--json out.json]
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

const args = process.argv.slice(2)
function arg(name, def) {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : def
}
const PORT = Number(arg('--port', '4291'))
const THROTTLE = Number(arg('--throttle', '0'))
const JSON_OUT = arg('--json', '')

const ROUTES = ['/', '/test/keyboard', '/report']
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, throttle: 1 },
  { name: 'mobile', width: 390, height: 844, throttle: THROTTLE || 1 },
]

function startPreview() {
  const child = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
    cwd: ROOT,
    stdio: 'ignore',
    detached: false,
  })
  return child
}

async function waitForServer(url, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url)
      if (res.ok) return true
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  return false
}

const OBSERVER = () => {
  const w = globalThis
  w.__perf = { fcp: 0, lcp: 0, cls: 0, shifts: [] }
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (e.name === 'first-contentful-paint') w.__perf.fcp = e.startTime
    }
  }).observe({ type: 'paint', buffered: true })
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) w.__perf.lcp = e.startTime
  }).observe({ type: 'largest-contentful-paint', buffered: true })
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (!e.hadRecentInput) {
        w.__perf.cls += e.value
        w.__perf.shifts.push({ value: e.value, at: Math.round(e.startTime) })
      }
    }
  }).observe({ type: 'layout-shift', buffered: true })
}

async function measure(browser, viewport, route) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: viewport.name === 'mobile' ? 2 : 1,
    isMobile: viewport.name === 'mobile',
    hasTouch: viewport.name === 'mobile',
    // Measure a cold load: a controlling service worker would serve the
    // precache and the request/byte counts would collapse to near zero.
    serviceWorkers: 'block',
  })
  const page = await context.newPage()
  let jsBytes = 0
  let requests = 0
  page.on('request', () => {
    requests++
  })
  // Count each script response body once. The content-length header is not
  // added on top: that double-counts every script that sends one.
  page.on('response', async (res) => {
    try {
      if (res.request().resourceType() === 'script') {
        const buf = await res.body()
        jsBytes += buf.length
      }
    } catch {
      /* body not available */
    }
  })
  await page.addInitScript(OBSERVER)
  const cdp = await context.newCDPSession(page)
  if (viewport.throttle && viewport.throttle > 1) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: viewport.throttle })
  }
  await page.goto(`http://localhost:${PORT}${route}`, { waitUntil: 'load' })
  await page
    .locator('h1')
    .first()
    .waitFor({ state: 'visible' })
    .catch(() => {})
  await page.waitForTimeout(2000)
  const perf = await page.evaluate(() => globalThis.__perf)
  await context.close()
  return {
    route,
    viewport: viewport.name,
    fcp: Math.round(perf.fcp),
    lcp: Math.round(perf.lcp),
    cls: Number(perf.cls.toFixed(4)),
    jsKB: Number((jsBytes / 1024).toFixed(1)),
    requests,
    shifts: perf.shifts,
  }
}

const server = startPreview()
const results = []
try {
  const up = await waitForServer(`http://localhost:${PORT}/`)
  if (!up) throw new Error('preview server did not start')
  const browser = await chromium.launch()
  for (const viewport of VIEWPORTS) {
    for (const route of ROUTES) {
      const r = await measure(browser, viewport, route)
      results.push(r)
      console.log(
        `${r.viewport.padEnd(8)} ${r.route.padEnd(16)} FCP ${String(r.fcp).padStart(5)}  LCP ${String(
          r.lcp,
        ).padStart(
          5,
        )}  CLS ${String(r.cls).padStart(7)}  JS ${String(r.jsKB).padStart(6)}KB  req ${r.requests}`,
      )
    }
  }
  await browser.close()
} finally {
  server.kill('SIGTERM')
}

if (JSON_OUT) {
  const out = path.isAbsolute(JSON_OUT) ? JSON_OUT : path.join(ROOT, JSON_OUT)
  fs.writeFileSync(out, JSON.stringify(results, null, 2))
  console.log(`wrote ${out}`)
}
