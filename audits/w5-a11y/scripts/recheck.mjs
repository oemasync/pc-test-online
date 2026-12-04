// Re-check every w5 finding against the merged tree (e33b043).
// One browser, one pass, JSON out.
import { launch, newPage, saveJson, AXE_SRC } from './lib.mjs'

const R = {}
const browser = await launch()
const settle = async (p) => {
  await p.waitForTimeout(900)
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}

try {
  // F1 link-name: accessible name of the top-bar tab links, 3 widths
  R.linkName = {}
  for (const w of [1280, 390, 320]) {
    const p = await newPage(browser, { scheme: 'light', width: w, height: 900 })
    await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
    await p.locator('.tabs__item').first().waitFor({ state: 'attached', timeout: 90000 })
    await settle(p)
    R.linkName[w] = await p.evaluate(() =>
      [...document.querySelectorAll('.tabs__item')].map((a) => {
        const l = a.querySelector('.tabs__label')
        return {
          href: a.getAttribute('href'),
          labelDisplay: l ? getComputedStyle(l).display : null,
          aria: a.getAttribute('aria-label'),
          title: a.getAttribute('title'),
          svgTitle: a.querySelector('svg title')?.textContent ?? null,
          text: a.textContent?.trim(),
        }
      }),
    )
    await p.context().close()
  }

  // F2 404 heading tree
  {
    const p = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await p.goto('http://localhost:4203/nope', { waitUntil: 'load', timeout: 120000 })
    await settle(p)
    R.notFound = await p.evaluate(() => ({
      h1: document.querySelectorAll('h1').length,
      headings: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => h.tagName + ' ' + h.textContent?.trim()),
    }))
    await p.context().close()
  }

  // F3 focus after in-app keyboard nav
  {
    const p = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
    await p.locator('.tabs__item').first().waitFor({ state: 'attached', timeout: 90000 })
    await p.evaluate(() => document.querySelector('.tabs__item[href="/report"]').focus())
    await p.keyboard.press('Enter')
    await p.waitForURL(/\/report/, { timeout: 90000 })
    await settle(p)
    R.focusAfterNav = await p.evaluate(() => ({
      tag: document.activeElement?.tagName,
      cls: String(document.activeElement?.className ?? '').slice(0, 30),
      h1: document.querySelector('h1')?.textContent?.trim().slice(0, 30),
      h1Focused: document.activeElement === document.querySelector('h1'),
    }))
    await p.context().close()
  }

  // F4 guided step indicator announcement
  {
    const p = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
    const b = p.getByRole('button', { name: 'Start full check' })
    await b.waitFor({ state: 'visible', timeout: 90000 })
    await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /start full check/i.test(x.textContent)).click())
    await p.waitForURL(/\/test\//, { timeout: 90000 })
    await settle(p)
    R.guided = await p.evaluate(() => {
      const g = document.querySelector('.tp-head__guided')
      return {
        text: g?.textContent?.replace(/\s+/g, ' ').trim(),
        live: g?.getAttribute('aria-live'),
        role: g?.getAttribute('role'),
        session: sessionStorage.getItem('pc-test-online:guided'),
      }
    })
    await p.context().close()
  }

  // F5 target sizes on a module route
  R.targets = {}
  for (const w of [1280, 390, 320]) {
    const p = await newPage(browser, { scheme: 'light', width: w, height: 900 })
    await p.goto('http://localhost:4203/test/system', { waitUntil: 'load', timeout: 120000 })
    await p.locator('.rows__row').first().waitFor({ state: 'attached', timeout: 90000 })
    await settle(p)
    R.targets[w] = await p.evaluate(() => {
      const sel =
        'button, select, input, textarea, a[href], [role="button"], [role="radio"], [role="tab"], [role="switch"], [tabindex]:not([tabindex="-1"])'
      const bad = []
      document.querySelectorAll(sel).forEach((el) => {
        const cs = getComputedStyle(el)
        if (cs.display === 'none' || cs.visibility === 'hidden') return
        if (cs.display === 'inline' && el.tagName === 'A') return
        const r = el.getBoundingClientRect()
        if (!r.width || !r.height) return
        if (r.width < 24 || r.height < 24)
          bad.push({
            tag: el.tagName,
            cls: String(el.className).slice(0, 40),
            w: Math.round(r.width),
            h: Math.round(r.height),
            name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 20),
          })
      })
      return bad
    })
    await p.context().close()
  }

  // F6 axe at 320 + 390, both schemes, all routes (the widths the old spec misses)
  R.axe = []
  const routes = [
    ['/', 'overview'],
    ['/kit', 'kit'],
    ['/report', 'report'],
    ['/nope', '404'],
    ...['benchmark', 'gamepad', 'webcam', 'touch', 'battery', 'system', 'display', 'sensors', 'mouse', 'speakers', 'microphone', 'keyboard'].map((m) => [`/test/${m}`, m]),
  ]
  for (const scheme of ['light', 'dark']) {
    for (const w of [390, 320]) {
      for (const [route, name] of routes) {
        const p = await newPage(browser, { scheme, width: w, height: 900 })
        await p.goto('http://localhost:4203' + route, { waitUntil: 'load', timeout: 120000 })
        await settle(p)
        await p.addScriptTag({ content: AXE_SRC })
        const v = await p.evaluate(async () => {
          const r = await window.axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'] },
          })
          return r.violations.map((x) => ({ id: x.id, impact: x.impact, n: x.nodes.length }))
        })
        R.axe.push({ scheme, w, route, name, v })
        await p.context().close()
      }
    }
  }
} finally {
  await browser.close()
}
saveJson('recheck-results.json', R)
console.log(JSON.stringify(R, null, 1))