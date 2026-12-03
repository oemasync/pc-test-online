// Full axe + layout scan: every route x {light,dark} x {390,1280}.
import { launch, newPage, goto, runAxe, layoutAudit, saveJson, MODULES } from './lib.mjs'

const ROUTES = [
  ['/', 'overview'],
  ['/kit', 'kit'],
  ['/report', 'report'],
  ['/this-route-does-not-exist', '404'],
  ...MODULES.map((m) => [`/test/${m}`, `test-${m}`]),
]

const VIEWPORTS = [
  { width: 390, height: 844, tag: '390' },
  { width: 1280, height: 900, tag: '1280' },
]

const results = []

const browser = await launch()
try {
  for (const scheme of ['light', 'dark']) {
    for (const vp of VIEWPORTS) {
      for (const [route, name] of ROUTES) {
        const page = await newPage(browser, { scheme, width: vp.width, height: vp.height })
        const entry = { route, name, scheme, vp: vp.tag, violations: [], layout: null, errors: [] }
        try {
          await goto(page, route)
          entry.mounted = await page.evaluate(() => Boolean(document.querySelector('h1')))
          entry.violations = await runAxe(page)
          entry.layout = await layoutAudit(page)
          entry.errors = page.errors.slice()
          if (vp.tag === '1280' || name === 'overview') {
            await page.screenshot({ path: `audits/w5-a11y/shots/${name}-${scheme}-${vp.tag}.png`, fullPage: true })
          }
        } catch (e) {
          entry.fatal = String(e).slice(0, 400)
        }
        results.push(entry)
        const v = entry.violations.map((x) => `${x.id}(${x.nodes.length})`).join(' ') || 'clean'
        console.log(`${scheme} ${vp.tag} ${route} :: ${v}`)
        await page.context().close()
      }
    }
  }
} finally {
  await browser.close()
}
saveJson('scan-results.json', results)
const bad = results.filter((r) => r.violations.length)
console.log(`\n=== ${results.length} scans, ${bad.length} with violations ===`)
for (const r of bad) console.log(`${r.scheme} ${r.vp} ${r.route}: ${r.violations.map((v) => v.id).join(', ')}`)