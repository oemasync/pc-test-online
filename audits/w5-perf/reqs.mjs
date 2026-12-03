// W5 perf audit: request path per route. Classifies every request as
// document / script / style / font / image / other, and lists which JS chunks
// and CSS files are fetched, so code-splitting can be verified per route.
// Usage: node audits/w5-perf/reqs.mjs
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PERF_PORT ?? 4204)
const BASE = `http://127.0.0.1:${PORT}`
const routes = ['/', '/test/keyboard', '/test/benchmark', '/report', '/kit']

const browser = await chromium.launch()
const out = []
for (const route of routes) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' })
  const page = await ctx.newPage()
  const reqs = []
  page.on('request', (r) => reqs.push({ url: r.url(), type: r.resourceType() }))
  await page.goto(`${BASE}${route}`, { waitUntil: 'load' })
  await page.locator('h1').first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {})
  await page.waitForTimeout(1200)
  const byType = {}
  for (const r of reqs) byType[r.type] = (byType[r.type] ?? 0) + 1
  const scripts = reqs.filter((r) => r.type === 'script').map((r) => path.basename(new URL(r.url).pathname))
  const styles = reqs.filter((r) => r.type === 'stylesheet').map((r) => path.basename(new URL(r.url).pathname))
  const fonts = reqs.filter((r) => r.type === 'font').map((r) => path.basename(new URL(r.url).pathname))
  const other = reqs.filter((r) => !['script', 'stylesheet', 'font', 'document'].includes(r.type))
  out.push({ route, total: reqs.length, byType, scripts: scripts.sort(), styles: styles.sort(), fonts: fonts.sort(), other: other.map((o) => `${o.type} ${o.url}`) })
  console.log(`\n=== ${route} (${reqs.length} requests) ${JSON.stringify(byType)}`)
  console.log(`  scripts(${scripts.length}): ${scripts.sort().join(' ')}`)
  console.log(`  styles(${styles.length}): ${styles.sort().join(' ')}`)
  console.log(`  fonts: ${fonts.sort().join(' ')}`)
  if (other.length) console.log(`  other: ${other.map((o) => `${o.type}:${path.basename(new URL(o.url).pathname)}`).join(' ')}`)
  await ctx.close()
}
await browser.close()
fs.writeFileSync(path.join(__dirname, 'reqs.json'), JSON.stringify(out, null, 2))
console.log('\nwrote audits/w5-perf/reqs.json')