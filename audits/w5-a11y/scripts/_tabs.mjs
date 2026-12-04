import { launch, newPage } from './lib.mjs'
const b = await launch()
const p = await newPage(b, { scheme: 'light', width: 1280, height: 900 })
await p.goto('http://localhost:4203/test/display', { waitUntil: 'load', timeout: 120000 })
await p.locator('.kit-tabs__tab').first().waitFor({ state: 'attached', timeout: 90000 })
console.log(JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.kit-tabs__tab')].map(t => {
  const panel = t.getAttribute('aria-controls') ? document.getElementById(t.getAttribute('aria-controls')) : null
  return { role: t.getAttribute('role'), sel: t.getAttribute('aria-selected'), tabindex: t.getAttribute('tabindex'),
    id: t.id, name: t.textContent?.trim().slice(0,18),
    panel: panel ? { role: panel.getAttribute('role'), labelledby: panel.getAttribute('aria-labelledby'), hidden: panel.hidden, cls: panel.className } : null }
})), null, 1))
const t0 = p.locator('.kit-tabs__tab').first()
await t0.focus()
await p.keyboard.press('ArrowRight')
console.log('after ArrowRight:', await p.evaluate(() => ({ focus: document.activeElement?.textContent?.trim().slice(0,18), sel: document.querySelector('.kit-tabs__tab[aria-selected="true"]')?.textContent?.trim().slice(0,18) })))
await b.close()
