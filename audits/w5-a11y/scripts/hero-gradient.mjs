// The hero headline's second line is `color: transparent` + background-clip:text,
// so its "text colour" is a gradient. Measure the real painted contrast: the
// brightest text pixel vs the darkest backdrop pixel in the element's box.
import { launch, newPage, goto, saveJson } from './lib.mjs'
import { decodePng, lum } from './png.mjs'

const contrast = (a, b) => {
  const la = lum(a), lb = lum(b)
  const hi = Math.max(la, lb), lo = Math.min(la, lb)
  return (hi + 0.05) / (lo + 0.05)
}

const out = []
const browser = await launch()
try {
  for (const scheme of ['light', 'dark']) {
    const page = await newPage(browser, { scheme, width: 1280, height: 900 })
    await goto(page, '/')
    const info = await page.evaluate(() => {
      const el = document.querySelector('.text-gradient')
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      return {
        box: [r.left, r.top, r.width, r.height],
        bgImage: cs.backgroundImage,
        clip: cs.webkitBackgroundClip ?? cs.backgroundClip,
        color: cs.color,
        size: parseFloat(cs.fontSize),
        weight: parseInt(cs.fontWeight, 10) || 400,
      }
    })
    const png = decodePng(await page.screenshot())
    const px = (x, y) => {
      const i = (Math.round(y) * png.w + Math.round(x)) * png.channels
      return [png.data[i], png.data[i + 1], png.data[i + 2]]
    }
    const [l, tp, w, h] = info.box
    // background = the darkest pixel in the band above the glyphs (the hero bg)
    const bgSamples = []
    for (let x = l + 2; x < l + w - 2; x += 2) bgSamples.push(px(x, tp - 3))
    const bg = bgSamples.sort((a, b) => lum(a) - lum(b))[0]
    // text = the brightest pixel inside the box (the gradient's light end)
    let text = [0, 0, 0]
    let best = -1
    for (let y = tp + 1; y < tp + h - 1; y += 1) {
      for (let x = l + 1; x < l + w - 1; x += 1) {
        const c = px(x, y)
        const l2 = lum(c)
        if (l2 > best) {
          best = l2
          text = c
        }
      }
    }
    const c = contrast(text, bg)
    const large = info.size >= 24 || (info.size >= 18.66 && info.weight >= 700)
    const need = large ? 3 : 4.5
    out.push({ scheme, ...info, text, bg, contrast: +c.toFixed(2), need, pass: c >= need })
    console.log(`${scheme} .text-gradient text=rgb(${text}) bg=rgb(${bg}) contrast ${c.toFixed(2)}:1 need ${need} ${info.size}px/${info.weight} clip=${info.clip} ${c >= need ? 'PASS' : 'FAIL'}`)
    await page.context().close()
  }
} finally {
  await browser.close()
}
saveJson('hero-gradient.json', out)