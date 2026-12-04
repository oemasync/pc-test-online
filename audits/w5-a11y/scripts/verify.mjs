// Remaining open questions, one run:
//  1. accessible name of the top-bar tab links at 1280 / 390 / 320
//  2. focus after an in-app route change (keyboard user)
//  3. 404 heading levels
//  4. target sizes at 1280 / 390 / 320 on a module route
import { launch, newPage, saveJson } from './lib.mjs'

const W = [1280, 390, 320]
const out = { names: {}, focusAfterNav: null, notFound: null, targets: {} }
const browser = await launch()
try {
  for (const w of W) {
    const p = await newPage(browser, { scheme: 'light', width: w, height: 900 })
    await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
    await p.locator('.tabs__item').first().waitFor({ state: 'attached', timeout: 90000 })
    out.names[w] = await p.evaluate(() =>
      [...document.querySelectorAll('.tabs__item')].map((a) => {
        const lbl = a.querySelector('.tabs__label')
        return {
          href: a.getAttribute('href'),
          labelDisplay: lbl ? getComputedStyle(lbl).display : null,
          hasAriaLabel: a.hasAttribute('aria-label'),
          hasTitle: a.hasAttribute('title'),
          svgTitle: a.querySelector('svg title')?.textContent ?? null,
          text: a.textContent?.trim(),
        }
      }),
    )
    await p.context().close()
  }

  // focus after in-app navigation, keyboard only
  {
    const p = await newPage(browser, { scheme: 'light', width: 1280, height: 900 })
    await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
    await p.locator('.tabs__item').first().waitFor({ state: 'attached', timeout: 90000 })
    const link = p.locator('.tabs__item[href="/report"]')
    await link.focus()
    await p.keyboard.press('Enter')
    await p.waitForURL(/\/report/, { timeout: 90000 })
    await p.waitForTimeout(600)
    out.focusAfterNav = await p.evaluate(() => ({
      tag: document.activeElement?.tagName,
      id: document.activeElement?.id,
      cls: String(document.activeElement?.className ?? '').slice(0, 40),
      text: (document.activeElement?.textContent ?? '').trim().slice(0, 30),
      h1: document.querySelector('h1')?.textContent?.trim(),
    }))
    await p.context().close()
  }

  // 404 headings
  {
    const p = await newPage(browser, { scheme: 'dark', width: 390, height: 844 })
    await p.goto('http://localhost:4203/nope', { waitUntil: 'load', timeout: 120000 })
    await p.waitForTimeout(1200)
    out.notFound = await p.evaluate(() => ({
      headings: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => h.tagName + ' ' + h.textContent?.trim()),
    }))
    await p.context().close()
  }

  // target sizes on a module route
  for (const w of W) {
    const p = await newPage(browser, { scheme: 'light', width: w, height: 900 })
    await p.goto('http://localhost:4203/test/system', { waitUntil: 'load', timeout: 120000 })
    await p.locator('.rows__row').first().waitFor({ state: 'attached', timeout: 90000 })
    out.targets[w] = await p.evaluate(() => {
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
            cls: String(el.className).slice(0, 44),
            w: Math.round(r.width),
            h: Math.round(r.height),
            name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 22),
          })
      })
      return bad
    })
    await p.context().close()
  }
} finally {
  await browser.close()
}
saveJson('verify-results.json', out)
console.log(JSON.stringify(out, null, 1))