// W5 perf audit: in-app (SPA) navigation leak probe. Unlike leaks.mjs (full page
// loads) this exercises the real route teardown path: rAF, timers, listeners,
// MediaStream tracks, AudioContexts, object URLs, workers and heap across 10
// in-app visits to a module followed by a return to the overview.
// Usage: node audits/w5-perf/leaks-spa.mjs [route ...] [--rounds 10]
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PERF_PORT ?? 4204)
const args = process.argv.slice(2)
const ROUNDS = Number(args[args.indexOf('--rounds') + 1] ?? 10)
const routes = args.filter((a) => !a.startsWith('--') && !/^\d+$/.test(a))
const TARGETS = routes.length ? routes : ['/test/keyboard', '/test/display', '/test/benchmark']

const TRACK = () => {
  const w = window
  const s = (w.__leak = {
    rafPending: 0,
    rafEver: 0,
    timeouts: 0,
    intervals: 0,
    listeners: 0,
    tracks: 0,
    liveTracks: 0,
    audioCtx: 0,
    blobUrls: 0,
    workers: 0,
    heapMB: 0,
  })
  let pending = 0
  const raf = w.requestAnimationFrame.bind(w)
  const caf = w.cancelAnimationFrame.bind(w)
  w.requestAnimationFrame = (cb) => {
    pending++
    s.rafEver++
    return raf((t) => {
      pending--
      cb(t)
    })
  }
  w.cancelAnimationFrame = () => {
    pending--
    return caf(...arguments)
  }
  const st = w.setTimeout.bind(w)
  const ct = w.clearTimeout.bind(w)
  w.setTimeout = (fn, d, ...a) => (s.timeouts++, st(fn, d, ...a))
  w.clearTimeout = (h) => (s.timeouts--, ct(h))
  const si = w.setInterval.bind(w)
  const ci = w.clearInterval.bind(w)
  w.setInterval = (fn, d, ...a) => (s.intervals++, si(fn, d, ...a))
  w.clearInterval = (h) => (s.intervals--, ci(h))
  const al = w.addEventListener.bind(w)
  const rl = w.removeEventListener.bind(w)
  w.addEventListener = (t, fn, o) => (s.listeners++, al(t, fn, o))
  w.removeEventListener = (t, fn, o) => (s.listeners--, rl(t, fn, o))
  if (w.AudioContext) {
    const AC = w.AudioContext
    w.AudioContext = class extends AC {
      constructor(...a) {
        super(...a)
        s.audioCtx++
      }
      close(...a) {
        s.audioCtx--
        return super.close(...a)
      }
    }
  }
  const gUM = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices)
  if (gUM) {
    navigator.mediaDevices.getUserMedia = async (...a) => {
      const stream = await gUM(...a)
      const ts = stream.getTracks()
      s.tracks += ts.length
      s.liveTracks += ts.length
      for (const t of ts) {
        t.addEventListener('ended', () => (s.liveTracks--))
        const stop = t.stop.bind(t)
        t.stop = () => {
          s.liveTracks--
          return stop()
        }
      }
      return stream
    }
  }
  const cou = w.URL.createObjectURL.bind(w.URL)
  const rou = w.URL.revokeObjectURL.bind(w.URL)
  w.URL.createObjectURL = (b) => (s.blobUrls++, cou(b))
  w.URL.revokeObjectURL = (u) => (s.blobUrls--, rou(u))
  if (w.Worker) {
    const W = w.Worker
    w.Worker = class extends W {
      constructor(...a) {
        super(...a)
        s.workers++
      }
      terminate() {
        s.workers--
        return super.terminate()
      }
    }
  }
  s.counts = { get rafPending() { return pending } }
  setInterval(() => {
    s.rafPending = pending
    if (performance.memory) s.heapMB = Math.round(performance.memory.usedJSHeapSize / 1048576)
  }, 400)
}

const browser = await chromium.launch({
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-precise-memory-info'],
})
// ROUTE_MODE=router -> real <router-link> clicks (SPA); default -> history API.
const ROUTE_MODE = process.env.ROUTE_MODE ?? 'history'
async function go(page, to) {
  if (ROUTE_MODE === 'router') {
    await page.evaluate((r) => {
      const a = document.createElement('a')
      a.href = r
      a.dataset.probe = '1'
      a.style.display = 'none'
      document.body.appendChild(a)
      a.click()
      a.remove()
    }, to)
  } else {
    await page.evaluate((r) => window.history.pushState({}, '', r), to)
    await page.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate')))
  }
}
const out = []
for (const route of TARGETS) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(TRACK)
  await page.goto(`http://127.0.0.1:${PORT}/`)
  await page.locator('.overview').first().waitFor({ state: 'visible' })
  await page.waitForTimeout(900)
  const snap = () => page.evaluate(() => ({ ...window.__leak, rafPending: window.__leak.counts.rafPending }))
  const baseline = await snap()
  const series = []
  for (let i = 0; i < ROUNDS; i++) {
    // in-app navigation (no page load)
    await go(page, route)
    await page.locator('h1').first().waitFor({ state: 'visible' })
    await page.waitForTimeout(900)
    const inside = await snap()
    await go(page, '/')
    await page.locator('.overview').first().waitFor({ state: 'visible' })
    await page.waitForTimeout(500)
    const after = await snap()
    series.push({ inside, after })
  }
  const last = series[series.length - 1].after
  const first = series[0].after
  const row = {
    route,
    rounds: ROUNDS,
    errors: errors.length,
    errorSample: errors.slice(0, 3),
    baseline,
    after1: first,
    afterN: last,
    delta: {
      rafPending: last.rafPending - first.rafPending,
      timeouts: last.timeouts - first.timeouts,
      intervals: last.intervals - first.intervals,
      listeners: last.listeners - first.listeners,
      liveTracks: last.liveTracks - first.liveTracks,
      audioCtx: last.audioCtx - first.audioCtx,
      blobUrls: last.blobUrls - first.blobUrls,
      workers: last.workers - first.workers,
      heapMB: last.heapMB - first.heapMB,
    },
    series,
  }
  out.push(row)
  console.log(JSON.stringify({ route, errors: row.errors, errorSample: row.errorSample, baseline, after1: first, afterN: last, delta: row.delta }, null, 2))
  await context.close()
}
await browser.close()
fs.writeFileSync(path.join(__dirname, 'leaks-spa.json'), JSON.stringify(out, null, 2))
console.log('wrote audits/w5-perf/leaks-spa.json')