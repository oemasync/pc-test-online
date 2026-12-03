// W5 perf audit: isolate module-level (non-Vue) code cost. Loads the built app,
// then measures the time to import each module chunk and evaluate it in the page
// (the registry's import() is the same one the router uses).
// Usage: node audits/w5-perf/modcost.mjs
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DIST = path.resolve(__dirname, '../../dist/assets')
const PORT = Number(process.env.PERF_PORT ?? 4204)
const BASE = `http://127.0.0.1:${BASE_PORT()}`
function BASE_PORT() {
  return PORT
}

const chunks = fs
  .readdirSync(DIST)
  .filter((f) => f.endsWith('.js') && /(Test|Page)-/.test(f))
  .sort()

const browser = await chromium.launch()
const ctx = await browser.newContext({ serviceWorkers: 'block' })
const page = await ctx.newPage()
await page.goto(`${BASE}/`)
await page.locator('.overview').first().waitFor({ state: 'visible' })
await page.waitForTimeout(800)

const rows = []
for (const c of chunks) {
  const r = await page.evaluate(async (file) => {
    const t0 = performance.now()
    await import(`/assets/${file}?probe=${Date.now()}`)
    const t1 = performance.now()
    return { ms: Number((t1 - t0).toFixed(2)) }
  }, c)
  rows.push({ chunk: c, importMs: r.ms, kb: Number((fs.statSync(path.join(DIST, c)).size / 1024).toFixed(1)) })
  const kb = rows.at(-1).kb
  console.log(`${c.padEnd(34)} ${String(kb).padStart(6)}KB  import+eval ${r.ms}ms`)
}
await browser.close()
fs.writeFileSync(path.join(__dirname, 'modcost.json'), JSON.stringify(rows, null, 2))
console.log('\nwrote audits/w5-perf/modcost.json')