import { launch, newPage } from './lib.mjs'
const b = await launch()
const p = await newPage(b, { scheme: 'light', width: 390, height: 844 })
await p.goto('http://localhost:4203/', { waitUntil: 'load', timeout: 120000 })
await p.locator('.tabs__item').first().waitFor({ state: 'attached', timeout: 90000 })
console.log(JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.tabs__item')].map(a => {
  const lbl = a.querySelector('.tabs__label')
  const r = a.getBoundingClientRect()
  return { href: a.getAttribute('href'), text: JSON.stringify(a.textContent), labelW: lbl ? Math.round(lbl.getBoundingClientRect().width) : null,
    labelDisplay: lbl ? getComputedStyle(lbl).display : null, itemW: Math.round(r.width), itemH: Math.round(r.height),
    ariaHidden: a.getAttribute('aria-hidden'), svg: Boolean(a.querySelector('svg')) }
})), null, 1))
// 320 dock screenshot
const p2 = await newPage(b, { scheme: 'light', width: 320, height: 640 })
await p2.goto('http://localhost:4203/test/display', { waitUntil: 'load', timeout: 120000 })
await p2.locator('.tl__dock').first().waitFor({ state: 'attached', timeout: 90000 })
await p2.screenshot({ path: 'audits/w5-a11y/shots/320-light-display-dock.png' })
console.log('shot saved')
await b.close()
