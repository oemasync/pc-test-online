// Docked/overlaid text contrast from real pixels: the text colour is known, so
// every pixel in the element's box is the backdrop or an antialiasing blend of
// text-over-backdrop. The backdrop pixel is the one whose luminance is FARTHEST
// from the text's (backgrounds are what the text sits on; the glyph core and the
// blend are both between text and backdrop, never beyond it).
//
// usage: node box-contrast.mjs <worklist.json>
//   [{ scheme, route, selector, width?, height? }]
import { launch, newPage, goto, saveJson } from './lib.mjs'
import { decodePng, parseColor, lum } from './png.mjs'
import { readFileSync } from 'node:fs'

const work = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const contrast = (a, b) => {
  const la = lum(a), lb = lum(b)
  const hi = Math.max(la, lb), lo = Math.min(la, lb)
  return (hi + 0.05) / (lo + 0.05)
}

const out = []
const browser = await launch()
try {
  for (const item of work) {
    const page = await newPage(browser, {
      scheme: item.scheme,
      width: item.width ?? 1280,
      height: item.height ?? 900,
    })
    await goto(page, item.route)
    const info = await page.evaluate((sel) => {
      const el = document.querySelector(sel)
      if (!el) return null
      const cs = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      return {
        color: cs.color,
        size: parseFloat(cs.fontSize),
        weight: parseInt(cs.fontWeight, 10) || 400,
        box: [r.left, r.top, r.width, r.height],
        text: (el.textContent ?? '').trim().slice(0, 44),
      }
    }, item.selector)
    if (!info) {
      out.push({ ...item, error: 'not found' })
      console.log(`${item.scheme} ${item.route} ${item.selector} NOT FOUND`)
      await page.context().close()
      continue
    }
    const png = decodePng(await page.screenshot())
    const px = (x, y) => {
      const i = (Math.round(y) * png.w + Math.round(x)) * png.channels
      return [png.data[i], png.data[i + 1], png.data[i + 2]]
    }
    const [l, tp, w, h] = info.box
    const fg = parseColor(info.color)
    const fgL = lum(fg)
    let worst = Infinity
    let worstBg = null
    for (let y = tp + 1; y < tp + h - 1; y += 1) {
      for (let x = l + 1; x < l + w - 1; x += 1) {
        if (x < 0 || y < 0 || x >= png.w || y >= png.h) continue
        const bg = px(x, y)
        // keep the pixel farthest in luminance from the text: that is backdrop
        if (Math.abs(lum(bg) - fgL) < Math.abs(lum(worstBg ?? [0, 0, 0]) - fgL) && worstBg) continue
        const c = contrast(fg, bg)
        if (c < worst || !worstBg) {
          worst = c
          worstBg = bg
        }
      }
    }
    const large = info.size >= 24 || (info.size >= 18.66 && info.weight >= 700)
    const need = large ? 3 : 4.5
    out.push({ ...item, ...info, worst: +worst.toFixed(2), need, pass: worst >= need, worstBg: `rgb(${worstBg})` })
    console.log(
      `${item.scheme} ${item.route} ${item.selector} "${info.text}" worst ${worst.toFixed(2)}:1 need ${need} ${info.size}px/${info.weight} fg=${info.color} bg=${worstBg} ${worst >= need ? 'PASS' : 'FAIL'}`,
    )
    await page.context().close()
  }
} finally {
  await browser.close()
}
saveJson('box-contrast.json', out)