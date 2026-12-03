// W5 perf audit: long-task attribution. Instead of a full trace (the stream
// returns as one JSON blob Chromium writes incrementally), observe
// PerformanceLongTaskTiming in the page and attribute each task to the script
// that was executing when it started, using the attribution container.
// Usage: node audits/w5-perf/longtasks.mjs [route ...]
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PERF_PORT ?? 4204)
const BASE = `http://127.0.0.1:${PORT}`
const routes = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const TARGETS = routes.length ? routes : ['/', '/test/benchmark', '/kit']

const OBSERVER = () => {
  const w = window
  w.__lt = []
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        w.__lt.push({
          start: Math.round(e.startTime),
          dur: Math.round(e.duration),
          name: e.name,
          containerType: e.attribution?.[0]?.containerType,
          containerSrc: e.attribution?.[0]?.containerSrc,
          containerId: e.attribution?.[0]?.containerId,
        })
      }
    }).observe({ type: 'longtask', buffered: true })
  } catch {
    /* longtask not supported */
  }
}

const browser = await chromium.launch()
const out = []
for (const route of TARGETS) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' })
  const page = await ctx.newPage()
  const scripts = []
  page.on('response', (r) => {
    if (r.request().resourceType() === 'script') scripts.push([r.url().split('/').pop(), Date.now()])
  })
  await page.addInitScript(OBSERVER)
  await page.goto(`${BASE}${route}`, { waitUntil: 'load' })
  await page.locator('h1').first().waitFor({ state: 'visible', timeout: 25000 }).catch(() => {})
  await page.waitForTimeout(2500)
  const lt = await page.evaluate(() => window.__lt)
  const total = lt.reduce((a, b) => a + b.dur, 0)
  const byContainer = {}
  for (const t of lt) {
    const k = t.containerSrc ? t.containerSrc.split('/').pop() : t.containerType ?? 'unknown'
    if (!byContainer[k]) byContainer[k] = { n: 0, ms: 0 }
    byContainer[k].n++
    byContainer[k].ms += t.dur
  }
  const top = Object.entries(byContainer).sort((a, b) => b[1].ms - a[1].ms)
  const row = { route, count: lt.length, totalMs: total, byContainer: top, tasks: lt.sort((a, b) => b.dur - a.dur).slice(0, 12) }
  out.push(row)
  console.log(`\n=== ${route}: ${lt.length} long tasks, ${total}ms total`)
  for (const [k, v] of top) console.log(`  ${String(v.ms).padStart(6)}ms in ${v.n} task(s)  ${k}`)
  console.log('  longest:', lt.sort((a, b) => b.dur - a.dur).slice(0, 6).map((t) => `${t.dur}ms@${t.start}`).join(' '))
  await ctx.close()
}
await browser.close()
fs.writeFileSync(path.join(__dirname, 'longtasks.json'), JSON.stringify(out, null, 2))
console.log('\nwrote audits/w5-perf/longtasks.json')