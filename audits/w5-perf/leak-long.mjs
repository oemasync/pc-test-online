// W5 perf audit: memory + resource behaviour under a longer in-app session.
// 30 in-app visits to one module with a forced GC between rounds, so a real
// leak shows as a monotonic heap trend rather than allocator noise.
// Usage: node audits/w5-perf/leak-long.mjs <route> [rounds]
import { chromium } from 'playwright-core'
import { chromium as pwChromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PERF_PORT ?? 4204)
const BASE = `http://127.0.0.1:${PORT}`
const route = process.argv[2] ?? '/test/benchmark'
const ROUNDS = Number(process.argv[3] ?? 30)

const browser = await pwChromium.launch({ args: ['--enable-precise-memory-info', '--js-flags=--expose-gc'] })
const ctx = await browser.newContext()
const page = await ctx.newPage()
const cdp = await ctx.newCDPSession(page)
await cdp.send('HeapProfiler.enable')
await cdp.send('Performance.enable')

const heap = async () => {
  const { metrics } = await cdp.send('Performance.getMetrics')
  const jsHeap = metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0
  return { usedMB: Number((jsHeap / 1048576).toFixed(2)) }
}
const gc = async () => {
  try {
    await cdp.send('HeapProfiler.collectGarbage')
  } catch {
    /* not available */
  }
}

await page.goto(`${BASE}/`)
await page.locator('.overview').first().waitFor({ state: 'visible' })
await page.waitForTimeout(1000)
await gc()
const baseline = await heap()
const series = []
for (let i = 0; i < ROUNDS; i++) {
  await page.evaluate((r) => window.history.pushState({}, '', r), route)
  await page.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate')))
  await page.locator('h1').first().waitFor({ state: 'visible' })
  await page.waitForTimeout(600)
  await page.evaluate(() => {
    window.history.pushState({}, '', '/')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await page.locator('.overview').first().waitFor({ state: 'visible' })
  await page.waitForTimeout(300)
  await gc()
  series.push(await heap())
}
const first = series[0]
const last = series[series.length - 1]
const row = {
  route,
  rounds: ROUNDS,
  baseline,
  first,
  last,
  growthMB: Number((last.usedMB - first.usedMB).toFixed(2)),
  series: series.map((s) => s.usedMB),
}
fs.writeFileSync(path.join(__dirname, `leak-long-${route.replace(/\//g, '_')}.json`), JSON.stringify(row, null, 2))
console.log(JSON.stringify(row, null, 2))
await browser.close()