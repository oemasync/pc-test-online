// W5 perf audit: per-route transfer weight from a cold load (no service worker),
// with the byte weight of every resource type and the JS chunks actually fetched.
// Usage: node audits/w5-perf/routes.mjs
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PERF_PORT ?? 4204)
const BASE = `http://127.0.0.1:${PORT}`
const ids = fs
  .readdirSync(path.resolve(__dirname, '../../src/tests'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.resolve(__dirname, '../../src/tests', d.name, 'index.ts')))
  .map((d) => d.name)
  .sort()
const routes = ['/', ...ids.map((i) => `/test/${i}`), '/report', '/kit', '/nope-404']

const browser = await chromium.launch()
const rows = []
for (const route of routes) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' })
  const page = await ctx.newPage()
  const byType = {}
  const scripts = []
  let requests = 0
  page.on('request', () => requests++)
  page.on('response', async (res) => {
    const t = res.request().resourceType()
    try {
      const buf = await res.body()
      byType[t] = (byType[t] ?? 0) + buf.length
      if (t === 'script') scripts.push([res.url().split('/').pop(), buf.length])
    } catch {
      /* body unavailable */
    }
  })
  const t0 = Date.now()
  await page.goto(`${BASE}${route}`, { waitUntil: 'load' })
  await page.locator('h1').first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {})
  await page.waitForTimeout(1200)
  const loadMs = Date.now() - t0
  const total = Object.values(byType).reduce((a, b) => a + b, 0)
  rows.push({
    route,
    loadMs,
    requests,
    totalKB: Number((total / 1024).toFixed(1)),
    jsKB: Number(((byType.script ?? 0) / 1024).toFixed(1)),
    cssKB: Number(((byType.css ?? 0) / 1024).toFixed(1)),
    fontKB: Number(((byType.font ?? 0) / 1024).toFixed(1)),
    imgKB: Number(((byType.image ?? 0) / 1024).toFixed(1)),
    otherKB: Number(((total - (byType.script ?? 0) - (byType.css ?? 0) - (byType.font ?? 0) - (byType.image ?? 0)) / 1024).toFixed(1)),
    scripts: scripts.sort((a, b) => b[1] - a[1]).slice(0, 6).map(([f, b]) => `${f}:${(b / 1024).toFixed(1)}k`),
  })
  console.log(
    `${route.padEnd(18)} ${String(rows.at(-1).totalKB).padStart(7)}KB  js ${String(rows.at(-1).jsKB).padStart(6)}  css ${String(
      rows.at(-1).cssKB,
    ).padStart(5)}  font ${String(rows.at(-1).fontKB).padStart(5)}  req ${String(requests).padStart(3)}  ${loadMs}ms`,
  )
  await ctx.close()
}
await browser.close()
fs.writeFileSync(path.join(__dirname, 'routes.json'), JSON.stringify(rows, null, 2))
console.log('\nwrote audits/w5-perf/routes.json')