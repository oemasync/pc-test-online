// Distinguishes "text sits on a semi-transparent fill" (a real WCAG 1.4.3
// failure) from "the sample landed on the glyph's own antialiased pixels"
// (a sampling artefact): sample the element's own background colour at a point
// inside its padding box but outside the glyph run, plus the page background.
import { launch, newPage, goto, saveJson } from './lib.mjs'
import { decodePng, parseColor, ratio } from './png.mjs'

const CASES = [
  ['light', '/test/keyboard', '.tl__dock .kit-button--danger'],
  ['light', '/test/keyboard', '.tl__dock .tl__pass'],
  ['light', '/test/system', '.tl__dock .tl__pass'],
  ['light', '/test/keyboard', '.tl__dock .kit-button--primary'],
  ['light', '/kit', '.kit-button--primary'],
  ['light', '/kit', '.kit-button--danger'],
  ['dark', '/test/keyboard', '.tl__dock .kit-button--danger'],
  ['dark', '/test/system', '.tl__dock .tl__pass'],
  ['dark', '/test/display', '.runner__gate .kit-button--primary'],
]

const out = []
const browser = await launch()
try {
  for (const [scheme, route, sel] of CASES) {
    const page = await newPage(browser, { scheme, width: 1280, height: 900 })
    await goto(page, route)
    const info = await page.evaluate((s) => {
      const btn = document.querySelector(s)
      if (!btn) return null
      const label = btn.querySelector('.kit-button__label') ?? btn
      const cs = getComputedStyle(btn)
      const ls = getComputedStyle(label)
      const r = btn.getBoundingClientRect()
      return {
        found: true,
        bgColor: cs.backgroundColor,
        bgImage: cs.backgroundImage,
        opacity: cs.opacity,
        color: ls.color,
        size: parseFloat(ls.fontSize),
        weight: parseInt(ls.fontWeight, 10) || 400,
        disabled: btn.disabled ?? false,
        box: [r.left, r.top, r.width, r.height],
        labelBox: (() => {
          const q = label.getBoundingClientRect()
          return [q.left, q.top, q.width, q.height]
        })(),
      }
    }, sel)
    if (!info?.found) {
      console.log(scheme, route, sel, 'NOT FOUND')
      await page.context().close()
      continue
    }
    const png = decodePng(await page.screenshot())
    const px = (x, y) => {
      const i = (Math.round(y) * png.w + Math.round(x)) * png.channels
      return [png.data[i], png.data[i + 1], png.data[i + 2]]
    }
    const [bl, bt, bw, bh] = info.box
    const [ll, lt, lw, lh] = info.labelBox
    // sample inside the button but left of the label (padding area)
    const inset = px(bl + 3, bt + bh / 2)
    const above = px(bl + 3, bt - 3)
    const cInset = ratio(parseColor(info.color), inset)
    const cPage = ratio(parseColor(info.color), above)
    out.push({ scheme, route, sel, ...info, inset, above, cInset: +cInset.toFixed(2), cPage: +cPage.toFixed(2) })
    console.log(
      `${scheme} ${route} ${sel} disabled=${info.disabled} ${info.size}px/${info.weight} fg=${info.color} bg=${info.bgColor} img=${info.bgImage.slice(0, 30)} opacity=${info.opacity} :: on-fill ${cInset.toFixed(2)}:1 on-page ${cPage.toFixed(2)}:1`,
    )
    await page.context().close()
  }
} finally {
  await browser.close()
}
saveJson('button-contrast.json', out)