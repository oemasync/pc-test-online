// W5 perf audit: main-thread attribution from a real trace. Records a Chromium
// trace for a cold load of each route, then aggregates the top self-time
// functions/classes so the TBT source can be named instead of guessed.
// Usage: node audits/w5-perf/trace.mjs [route ...]
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PERF_PORT ?? 4204)
const BASE = `http://127.0.0.1:${PORT}`
const routes = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const TARGETS = routes.length ? routes : ['/', '/test/benchmark']

const browser = await chromium.launch()
const out = []
for (const route of TARGETS) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' })
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Tracing.start', {
    categories: 'devtools.timeline,disabled-by-default-devtools.timeline,blink.user_timing,cc,benchmark',
    transferMode: 'ReturnAsStream',
  })
  await page.goto(`${BASE}${route}`, { waitUntil: 'load' })
  await page.locator('h1').first().waitFor({ state: 'visible', timeout: 25000 }).catch(() => {})
  await page.waitForTimeout(2500)
  const done = new Promise((res) => cdp.once('Tracing.tracingComplete', res))
  await cdp.send('Tracing.end')
  const { stream } = await done
  let data = ''
  if (stream) {
    let EOF = false
    while (!EOF) {
      const r = await cdp.send('IO.read', { handle: stream })
      data += r.data
      EOF = r.eof
    }
    await cdp.send('IO.close', { handle: stream })
  }
  const events = data
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l)
      } catch {
        return null
      }
    })
    .filter(Boolean)
  const self = new Map()
  const byName = new Map()
  const open = new Map()
  for (const e of events) {
    if (e.ph === 'X' && e.dur != null) {
      const key = `${e.name}|${e.tid}`
      if (!open.has(key)) open.set(key, [])
      open.get(key).push(e)
    }
    if (e.ph === 'B' && e.dur == null) {
      const key = `${e.name}|${e.tid}`
      if (!open.has(key)) open.set(key, [])
      open.get(key).push(e)
    }
    if (e.ph === 'E') {
      const key = `${e.name}|${e.tid}`
      const st = open.get(key)
      if (st && st.length) st.pop()
    }
  }
  // simpler: sum 'dur' per (name) for complete events, used as a proxy
  for (const e of events) {
    if (e.ph === 'X' && typeof e.dur === 'number') {
      byName.set(e.name, (byName.get(e.name) ?? 0) + e.dur)
    }
  }
  // RunTask self time approximated by subtracting children is complex; report
  // the total per event name plus the top long tasks instead.
  const longTasks = events
    .filter((e) => e.name === 'RunTask' && e.dur > 50000)
    .map((e) => Math.round(e.dur / 1000))
    .sort((a, b) => b - a)
  const top = [...byName.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18)
  const row = {
    route,
    events: events.length,
    longTasksMs: longTasks.length,
    longTaskTotalMs: longTasks.reduce((a, b) => a + b, 0),
    longestTasksMs: longTasks.slice(0, 10),
    top: top.map(([n, d]) => [n, Math.round(d / 1000)]),
  }
  out.push(row)
  console.log(`\n=== ${route}: ${events.length} events, ${longTasks.length} tasks >50ms totalling ${row.longTaskTotalMs}ms`)
  console.log('  longest:', longTasks.slice(0, 8).join(', '))
  for (const [n, d] of top) console.log(`  ${String(d).padStart(6)}ms  ${n}`)
  await ctx.close()
}
await browser.close()
fs.writeFileSync(path.join(__dirname, 'trace.json'), JSON.stringify(out, null, 2))
console.log('\nwrote audits/w5-perf/trace.json')