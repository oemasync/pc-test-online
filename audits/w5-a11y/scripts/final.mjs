// Final consolidated checks:
//  * axe at 320px (the width the existing spec never scans)
//  * reduced motion across every route
//  * guided indicator + Escape semantics
import { launch, newPage, goto, saveJson, MODULES, AXE_SRC } from './lib.mjs'

const ROUTES = [
  ['/', 'overview'],
  ['/kit', 'kit'],
  ['/report', 'report'],
  ['/this-route-does-not-exist', '404'],
  ...MODULES.map((m) => [`/test/${m}`, `test-${m}`]),
]

const out = { axe320: [], reduced: {}, guided: {} }
const browser = await launch()
try {
  // axe at 320
  for (const scheme of ['light', 'dark']) {
    for (const [route, name] of ROUTES) {
      const page = await newPage(browser, { scheme, width: 320, height: 640 })
      await goto(page, route)
      await page.addScriptTag({ content: AXE_SRC })
      const v = await page.evaluate(async () => {
        const r = await window.axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'] },
        })
        return r.violations.map((x) => ({ id: x.id, impact: x.impact, n: x.nodes.length, targets: x.nodes.slice(0, 3).map((n) => n.target.join(' ')) }))
      })
      out.axe320.push({ scheme, route, name, v })
      if (v.length) console.log(`320 ${scheme} ${route}: ${v.map((x) => `${x.id}(${x.n})`).join(' ')}`)
      await page.context().close()
    }
  }

  // reduced motion, every route
  for (const [route, name] of ROUTES) {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900, reducedMotion: 'reduce' })
    await goto(page, route)
    const n = await page.evaluate(() => {
      const dur = (v) =>
        v
          .split(',')
          .map((p) => parseFloat(p))
          .reduce((m, x) => (Number.isFinite(x) ? Math.max(m, x) : m), 0)
      const bad = []
      document.querySelectorAll('body *').forEach((el) => {
        const cs = getComputedStyle(el)
        if (dur(cs.transitionDuration) > 0.05) bad.push(`transition ${el.className}`)
        if (dur(cs.animationDuration) > 0.05) bad.push(`animation ${el.className}`)
      })
      return [...new Set(bad)].slice(0, 6)
    })
    out.reduced[name] = n
    if (n.length) console.log(`reduced ${route}: ${n.join(', ')}`)
    await page.context().close()
  }

  // guided indicator semantics
  {
    const page = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await page.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
    const btn = page.getByRole('button', { name: 'Start full check' })
    await btn.waitFor({ state: 'visible', timeout: 90000 })
    await btn.click({ timeout: 90000 })
    await page.waitForURL(/\/test\//, { timeout: 90000 })
    await page.locator('.tp-head').first().waitFor({ state: 'attached', timeout: 60000 })
    out.guided = await page.evaluate(() => {
      const g = document.querySelector('.tp-head__guided')
      const stop = document.querySelector('.tp-head__guided-stop')
      return {
        text: g?.textContent?.replace(/\s+/g, ' ').trim(),
        ariaLive: g?.getAttribute('aria-live'),
        role: g?.getAttribute('role'),
        stopTag: stop?.tagName,
        stopName: stop?.textContent?.trim(),
        stopAria: stop?.getAttribute('aria-label'),
      }
    })
    console.log('guided:', JSON.stringify(out.guided))
    await page.context().close()
  }
} finally {
  await browser.close()
}
saveJson('final-results.json', out)