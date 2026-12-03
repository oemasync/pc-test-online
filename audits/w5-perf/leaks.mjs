// W5 perf audit: runtime resource-leak probe.
// Navigates into and out of each module 10x in a real browser and watches
// rAF handles, timers, event listeners, MediaStream tracks, AudioContexts,
// Blob object URLs and JS heap.
// Usage: node audits/w5-perf/leaks.mjs [route ...] [--rounds 10]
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
    timers: 0,
    intervals: 0,
    timeouts: 0,
    listeners: 0,
    tracks: 0,
    liveTracks: 0,
    audioCtx: 0,
    blobUrls: 0,
    workers: 0,
    heapMB: 0,
  })
  const counts = { rafPending: 0 }
  const raf = w.requestAnimationFrame.bind(w)
  const caf = w.cancelAnimationFrame.bind(w)
  w.requestAnimationFrame = (cb) => {
    counts.rafPending++
    s.rafEver++
    return raf((t) => {
      counts.rafPending--
      cb(t)
    })
  }
  w.cancelAnimationFrame = (h) => {
    counts.rafPending--
    return caf(h)
  }
  const st = w.setTimeout.bind(w)
  const ct = w.clearTimeout.bind(w)
  w.setTimeout = (fn, d, ...a) => {
    s.timeouts++
    return st(fn, d, ...a)
  }
  w.clearTimeout = (h) => (s.timeouts--, ct(h))
  const si = w.setInterval.bind(w)
  const ci = w.clearInterval.bind(w)
  w.setInterval = (fn, d, ...a) => {
    s.intervals++
    return si(fn, d, ...a)
  }
  w.clearInterval = (h) => (s.intervals--, ci(h))
  const al = w.addEventListener.bind(w)
  const rl = w.removeEventListener.bind(w)
  w.addEventListener = (t, fn, o) => {
    s.listeners++
    return al(t, fn, o)
  }
  w.removeEventListener = (t, fn, o) => {
    s.listeners--
    return rl(t, fn, o)
  }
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
      const tracks = stream.getTracks()
      s.tracks += tracks.length
      s.liveTracks += tracks.length
      for (const t of tracks) {
        t.addEventListener('ended', () => {
          s.liveTracks--
        })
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
  w.URL.createObjectURL = (b) => {
    s.blobUrls++
    return cou(b)
  }
  w.URL.revokeObjectURL = (u) => {
    s.blobUrls--
    return rou(u)
  }
  if (w.Worker) {
    const W = w.Worker
    w.Worker = class extends W {
      constructor(...a) {
        super(...a)
        s.workers++
        this.addEventListener('close', () => s.workers--)
      }
      terminate() {
        s.workers--
        return super.terminate()
      }
    }
  }
  s.counts = counts
  setInterval(() => {
    s.rafPending = counts.rafPending
    if (performance.memory) s.heapMB = Math.round(performance.memory.usedJSHeapSize / 1048576)
  }, 500)
}

const browser = await chromium.launch({
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-precise-memory-info'],
})
const out = []
for (const route of TARGETS) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(TRACK)
  await page.goto(`http://127.0.0.1:${PORT}/`)
  await page.locator('h1').first().waitFor({ state: 'visible' })
  await page.waitForTimeout(800)
  const baseline = await page.evaluate(() => ({ ...window.__leak }))
  const series = []
  for (let i = 0; i < ROUNDS; i++) {
    await page.goto(`http://127.0.0.1:${PORT}${route}`)
    await page.locator('h1').first().waitFor({ state: 'visible' })
    await page.waitForTimeout(700)
    await page.goto(`http://127.0.0.1:${PORT}/`)
    await page.locator('h1').first().waitFor({ state: 'visible' })
    await page.waitForTimeout(400)
    series.push(await page.evaluate(() => ({ ...window.__leak })))
  }
  const last = series[series.length - 1]
  const first = series[0]
  const row = {
    route,
    rounds: ROUNDS,
    errors: errors.length,
    errorSample: errors.slice(0, 2),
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
  console.log(JSON.stringify({ route, errors: row.errors, delta: row.delta, afterN: last }, null, 2))
  await context.close()
}
await browser.close()
fs.writeFileSync(path.join(__dirname, 'leaks.json'), JSON.stringify(out, null, 2))
console.log('wrote audits/w5-perf/leaks.json')