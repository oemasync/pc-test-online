// W5 perf audit: launch Chromium ourselves on a fixed debugging port and run
// Lighthouse against it (avoids chrome-launcher's dynamic-port handshake, which
// fails on this loaded host).
// Usage: node audits/w5-perf/lh2.mjs <route> <mobile|desktop>
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const LH = path.join(__dirname, 'lh', 'node_modules', 'lighthouse', 'cli', 'index.js')
const CHROME = '/root/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome'
const PORT = Number(process.env.PERF_PORT ?? 4204)
const DBG = Number(process.env.LH_DBG_PORT ?? 9411)
const PROF = `/root/.hermes/cache/scratch/lhprof-${DBG}`

const route = process.argv[2] ?? '/'
const formFactor = process.argv[3] ?? 'mobile'
const slug = `${route === '/' ? 'root' : route.replace(/\//g, '_')}-${formFactor}`
const outJson = path.join(__dirname, `lh-${slug}.json`)

fs.rmSync(PROF, { recursive: true, force: true })

const chrome = spawn(
  CHROME,
  [
    '--headless',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    `--remote-debugging-port=${DBG}`,
    `--user-data-dir=${PROF}`,
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] },
)
let chromeErr = ''
chrome.stderr.on('data', (d) => {
  chromeErr += d.toString()
})

async function waitPort(n = 120) {
  for (let i = 0; i < n; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${DBG}/json/version`)
      if (r.ok) return true
    } catch {
      /* not yet */
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  return false
}

const up = await waitPort()
if (!up) {
  console.error('chrome did not open a debugging port')
  console.error(chromeErr.slice(-2000))
  chrome.kill('SIGKILL')
  process.exit(1)
}

const args = [
  LH,
  `http://127.0.0.1:${PORT}${route}`,
  `--port=${DBG}`,
  '--output=json',
  `--output-path=${outJson}`,
  `--form-factor=${formFactor}`,
  `--screenEmulation.mobile=${formFactor === 'mobile'}`,
  `--screenEmulation.width=${formFactor === 'mobile' ? 412 : 1350}`,
  `--screenEmulation.height=${formFactor === 'mobile' ? 823 : 940}`,
  `--screenEmulation.deviceScaleFactor=${formFactor === 'mobile' ? 2.625 : 1}`,
  '--screenEmulation.disabled=false',
  '--throttling-method=simulate',
  '--quiet',
]

const t0 = Date.now()
const loadBefore = fs.readFileSync('/proc/loadavg', 'utf8').trim()
const r = spawnSync(process.execPath, args, {
  encoding: 'utf8',
  timeout: 900000,
  maxBuffer: 64 * 1024 * 1024,
  env: { ...process.env, CHROME_PATH: CHROME },
})
const secs = ((Date.now() - t0) / 1000).toFixed(1)
const loadAfter = fs.readFileSync('/proc/loadavg', 'utf8').trim()
fs.writeFileSync(path.join(__dirname, `lh-${slug}.stdout.log`), r.stdout ?? '')
fs.writeFileSync(path.join(__dirname, `lh-${slug}.stderr.log`), r.stderr ?? '')
console.log(`lighthouse ${route} ${formFactor} exit=${r.status} in ${secs}s loadBefore=[${loadBefore}] loadAfter=[${loadAfter}]`)
chrome.kill('SIGKILL')

if (fs.existsSync(outJson)) {
  const j = JSON.parse(fs.readFileSync(outJson, 'utf8'))
  const a = j.audits
  // A failed run (NO_FCP / non-zero exit) produces an all-zero report. Writing it
  // over a previous good summary would destroy evidence, so keep the old file and
  // write the failed attempt to a separate .failed.json instead.
  const failed = r.status !== 0 || !a['first-contentful-paint'] || a['first-contentful-paint'].numericValue === 0
  if (failed) {
    fs.writeFileSync(path.join(__dirname, `lh-${slug}.failed.json`), JSON.stringify({ route, formFactor, exit: r.status, loadBefore, loadAfter, seconds: secs }, null, 2))
    console.log(`run FAILED (exit=${r.status}, no FCP) — kept previous lh-${slug}.summary.json, wrote lh-${slug}.failed.json`)
    chrome.kill('SIGKILL')
    process.exit(2)
  }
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
    lcpMs: Math.round(a['largest-contentful-paint']?.numericValue ?? 0),
    cls: a['cumulative-layout-shift']?.displayValue,
    tbt: a['total-blocking-time']?.displayValue,
    tbtMs: Math.round(a['total-blocking-time']?.numericValue ?? 0),
    tti: a['interactive']?.displayValue,
    ttiMs: Math.round(a['interactive']?.numericValue ?? 0),
    speedIndex: a['speed-index']?.displayValue,
    requests: a['network-requests']?.details?.items?.length,
    transferKB: a['total-byte-weight']?.numericValue
      ? Number((a['total-byte-weight'].numericValue / 1024).toFixed(1))
      : undefined,
    domElements: a['dom-size']?.numericValue,
  }
  fs.writeFileSync(path.join(__dirname, `lh-${slug}.summary.json`), JSON.stringify(row, null, 2))
  console.log(JSON.stringify(row, null, 2))
  const opps = Object.values(j.audits ?? {})
    .filter((x) => x.details?.type === 'opportunity' && x.numericValue > 0)
    .sort((x, y) => y.numericValue - x.numericValue)
    .slice(0, 6)
    .map((x) => `${x.id} ${Math.round(x.numericValue)}ms`)
  console.log('opportunities:', opps.join(' | '))
  const fails = Object.values(j.audits ?? {}).filter(
    (x) => x.score !== null && x.score < 0.9 && x.scoreDisplayMode !== 'informative' && x.scoreDisplayMode !== 'notApplicable',
  )
  console.log('audits<0.9:', fails.map((x) => `${x.id}=${x.score}`).join(', '))
}
if (r.status !== 0) console.error((r.stderr ?? '').slice(-1500))