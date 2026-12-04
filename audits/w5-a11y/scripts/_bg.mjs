import { launch, newPage } from './lib.mjs'
const b = await launch()
const p = await newPage(b, { scheme: 'light', width: 1280, height: 900 })
await p.goto('http://localhost:4203/test/keyboard', { waitUntil: 'load', timeout: 120000 })
await p.locator('.tl__dock').first().waitFor({ state: 'attached', timeout: 90000 })
console.log(await p.evaluate(() => {
  const dock = document.querySelector('.tl__dock')
  const btn = document.querySelector('.tl__dock .kit-button--danger')
  const label = btn?.querySelector('.kit-button__label')
  return {
    dockBg: getComputedStyle(dock).backgroundColor,
    dockImg: getComputedStyle(dock).backgroundImage,
    btnBg: btn ? getComputedStyle(btn).backgroundColor : null,
    labelColor: label ? getComputedStyle(label).color : null,
  }
}))
await b.close()
