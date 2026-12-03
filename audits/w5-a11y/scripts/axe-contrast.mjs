// axe contrast-only scan over every route x scheme, plus the incomplete list
// (elements axe could not decide, e.g. text over a gradient or backdrop-filter).
import { launch, newPage, goto, saveJson, MODULES, AXE_SRC } from './lib.mjs'

const ROUTES = [
  ['/', 'overview'],
  ['/kit', 'kit'],
  ['/report', 'report'],
  ['/this-route-does-not-exist', '404'],
  ...MODULES.map((m) => [`/test/${m}`, `test-${m}`]),
]

const out = []
const browser = await launch()
try {
  for (const scheme of ['light', 'dark']) {
    for (const [route, name] of ROUTES) {
      const page = await newPage(browser, { scheme, width: 1280, height: 900 })
      await goto(page, route)
      await page.addScriptTag({ content: AXE_SRC })
      const r = await page.evaluate(async () => {
        const res = await window.axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] } })
        const fmt = (n) => ({
          target: n.target,
          html: n.html.slice(0, 160),
          summary: (n.failureSummary ?? '').replace(/\n/g, ' ').slice(0, 220),
        })
        return {
          violations: res.violations.map((v) => ({ id: v.id, nodes: v.nodes.map(fmt) })),
          incomplete: res.incomplete.map((v) => ({ id: v.id, nodes: v.nodes.map(fmt) })),
        }
      })
      out.push({ scheme, route, name, ...r })
      console.log(`${scheme} ${route}: ${r.violations.reduce((a, v) => a + v.nodes.length, 0)} violations, ${r.incomplete.reduce((a, v) => a + v.nodes.length, 0)} undecidable`)
      for (const v of r.violations) for (const n of v.nodes) console.log('   V', n.target.join(' '), '|', n.summary)
      for (const v of r.incomplete) for (const n of v.nodes.slice(0, 4)) console.log('   ?', n.target.join(' '), '|', n.html.slice(0, 80))
      await page.context().close()
    }
  }
} finally {
  await browser.close()
}
saveJson('axe-contrast.json', out)