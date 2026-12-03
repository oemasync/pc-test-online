// W5 perf audit: Lighthouse runner for /, a heavy module and /kit, mobile + desktop.
// Usage: node audits/w5-perf/lh.mjs <route> <form-factor> [extra lighthouse args...]
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const LH = path.join(__dirname, 'lh', 'node_modules', 'lighthouse', 'cli', 'index.js')
const CHROME = '/root/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome'
const PORT = process.env.PERF_PORT ?? '4204'

const route = process.argv[2] ?? '/'
const formFactor = process.argv[3] ?? 'mobile'
const extra = process.argv.slice(4)

const slug = `${route === '/' ? 'root' : route.replace(/\//g, '_')}-${formFactor}`
const outJson = path.join(__dirname, `lh-${slug}.json`)
const outHtml = path.join(__dirname, `lh-${slug}.html`)

const screen = formFactor === 'mobile' ? '--preset=perf' : '--preset=perf'
const args = [
  LH,
  `http://127.0.0.1:${PORT}${route}`,
  `--chrome-path=${CHROME}`,
  '--chrome-flags=headless --no-sandbox --disable-dev-shm-usage --disable-gpu',
  `--output=json,html`,
  `--output-path=${outJson}`,
  `--form-factor=${formFactor}`,
  `--screenEmulation.mobile=${formFactor === 'mobile'}`,
  `--screenEmulation.width=${formFactor === 'mobile' ? 412 : 1350}`,
  `--screenEmulation.height=${formFactor === 'mobile' ? 823 : 940}`,
  `--screenEmulation.deviceScaleFactor=${formFactor === 'mobile' ? 2.625 : 1}`,
  `--screenEmulation.disabled=false`,
  '--throttling-method=simulate',
  '--quiet',
  ...extra,
]

const t0 = Date.now()
const r = spawnSync(process.execPath, args, {
  encoding: 'utf8',
  timeout: 900000,
  maxBuffer: 64 * 1024 * 1024,
  env: { ...process.env, CHROME_PATH: CHROME },
})
const secs = ((Date.now() - t0) / 1000).toFixed(1)
fs.writeFileSync(path.join(__dirname, `lh-${slug}.stdout.log`), r.stdout ?? '')
fs.writeFileSync(path.join(__dirname, `lh-${slug}.stderr.log`), r.stderr ?? '')
console.log(`lighthouse ${route} ${formFactor} exit=${r.status} in ${secs}s`)

if (fs.existsSync(outJson)) {
  const j = JSON.parse(fs.readFileSync(outJson, 'utf8'))
  const a = j.audits
  const row = {
    route,
    formFactor,
    url: j.finalDisplayedUrl ?? j.finalUrl,
    performance: Math.round((j.categories.performance?.score ?? 0) * 100),
    accessibility: Math.round((j.categories.accessibility?.score ?? 0) * 100),
    bestPractices: Math.round((j.categories['best-practices']?.score ?? 0) * 100),
    seo: Math.round((j.categories.seo?.score ?? 0) * 100),
    fcp: a['first-contentful-paint']?.displayValue,
    lcp: a['largest-contentful-paint']?.displayValue,
    lcpMs: a['largest-contentful-paint']?.numericValue,
    cls: a['cumulative-layout-shift']?.displayValue,
    tbt: a['total-blocking-time']?.displayValue,
    tti: a['interactive']?.displayValue,
    ttiMs: a['interactive']?.numericValue,
    si: a['speed-index']?.displayValue,
    tti2: a['mainthread-work-breakdown']?.displayValue,
    requests: a['network-requests']?.details?.items?.length,
    transferKB: a['total-byte-weight']?.numericValue
      ? Number((a['total-byte-weight'].numericValue / 1024).toFixed(1))
      : undefined,
    domSize: a['dom-size']?.displayValue,
  }
  fs.writeFileSync(path.join(__dirname, `lh-${slug}.summary.json`), JSON.stringify(row, null, 2))
  console.log(JSON.stringify(row, null, 2))
  // top opportunities
  const opps = Object.values(j.audits ?? {})
    .filter((x) => x.details?.type === 'opportunity' && x.numericValue > 0)
    .sort((a, b) => b.numericValue - a.numericValue)
    .slice(0, 6)
    .map((x) => ({ id: x.id, title: x.title, ms: Math.round(x.numericValue) }))
  console.log('opportunities:', JSON.stringify(opps))
  const fails = Object.values(j.audits ?? {}).filter((x) => x.score !== null && x.score < 0.9 && x.scoreDisplayMode !== 'informative')
  console.log('audits scoring <0.9:', fails.map((x) => `${x.id}=${x.score}`).join(', '))
}