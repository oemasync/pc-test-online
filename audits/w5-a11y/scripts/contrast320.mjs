// Why does the light-theme dock "Fail" label drop to 3.73:1 at 320px but pass at 1280?
import { launch, newPage, saveJson } from './lib.mjs'

const out = {}
const browser = await launch()
try {
  for (const w of [320, 390, 1280]) {
    const p = await newPage(browser, { scheme: 'light', width: w, height: 900 })
    await p.goto('http://localhost:4203/test/display', { waitUntil: 'load', timeout: 120000 })
    await p.locator('.tl__dock').first().waitFor({ state: 'attached', timeout: 90000 })
    out[w] = await p.evaluate(() => {
      const dock = document.querySelector('.tl__dock')
      const btn = document.querySelector('.tl__dock .kit-button--danger')
      const label = btn?.querySelector('.kit-button__label')
      const r = btn.getBoundingClientRect()
      const cx = Math.round(r.left + r.width / 2)
      const cy = Math.round(r.top + r.height / 2)
      // what element is actually painted behind the button centre?
      const behind = document.elementFromPoint(cx, cy)
      const dr = dock.getBoundingClientRect()
      return {
        dockH: Math.round(dr.height),
        dockTop: Math.round(dr.top),
        btnBg: getComputedStyle(btn).backgroundColor,
        labelColor: getComputedStyle(label).color,
        dockBg: getComputedStyle(dock).backgroundColor,
        dockBackdrop: getComputedStyle(dock).backdropFilter,
        behindTag: behind?.tagName + '.' + String(behind?.className).slice(0, 30),
        behindBg: behind ? getComputedStyle(behind).backgroundColor : null,
        vw: innerWidth,
      }
    })
    if (w === 320) await p.screenshot({ path: 'audits/w5-a11y/shots/320-light-display-full.png', fullPage: false })
    await p.context().close()
  }
} finally {
  await browser.close()
}
saveJson('contrast320.json', out)
console.log(JSON.stringify(out, null, 1))