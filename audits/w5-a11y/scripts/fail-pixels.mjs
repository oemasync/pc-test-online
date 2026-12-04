// Pixel-accurate contrast of the dock "Fail" label at 320/390/1280, light + dark.
// Screenshots the page, locates the label, decodes the PNG and measures the darkest
// (text) and lightest (backdrop) pixels inside the label box.
import { launch, newPage, saveJson } from './lib.mjs'
import { decodePng } from './png.mjs'
import { readFileSync } from 'node:fs'

const lum = (r, g, b) => {
  const f = (v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const ratio = (a, b) => {
  const l1 = lum(...a)
  const l2 = lum(...b)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

const out = {}
const browser = await launch()
try {
  for (const scheme of ['light', 'dark']) {
    for (const w of [320, 390, 1280]) {
      const p = await newPage(browser, { scheme, width: w, height: 900 })
      await p.goto('http://localhost:4203/test/display', { waitUntil: 'load', timeout: 120000 })
      await p.locator('.tl__dock').first().waitFor({ state: 'attached', timeout: 90000 })
      const box = await p.evaluate(() => {
        const l = document.querySelector('.tl__dock .kit-button--danger .kit-button__label')
        const r = l.getBoundingClientRect()
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
      })
      const file = `audits/w5-a11y/shots/fail-${scheme}-${w}.png`
      await p.screenshot({ path: file })
      const png = decodePng(readFileSync(file))
      // sample the label box, inset by 1px to avoid the button's own edge
      let darkest = null
      let lightest = null
      for (let y = box.y + 1; y < box.y + box.h - 1; y++) {
        for (let x = box.x + 1; x < box.x + box.w - 1; x++) {
          const i = (y * png.w + x) * png.channels
          const px = [png.data[i], png.data[i + 1], png.data[i + 2]]
          const l = lum(...px)
          if (!darkest || l < darkest.l) darkest = { px, l }
          if (!lightest || l > lightest.l) lightest = { px, l }
        }
      }
      out[`${scheme}-${w}`] = {
        box,
        darkest: darkest.px,
        lightest: lightest.px,
        ratio: Number(ratio(darkest.px, lightest.px).toFixed(2)),
      }
      await p.context().close()
    }
  }
} finally {
  await browser.close()
}
saveJson('fail-label-pixels.json', out)
console.log(JSON.stringify(out, null, 1))