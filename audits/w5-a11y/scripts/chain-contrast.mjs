// Resolve each axe "incomplete" node by compositing the element's own background
// chain (including alpha) over the page background — the model axe uses when it
// can decide, and the only honest answer for translucent chips over a gradient.
//
// usage: node chain-contrast.mjs <worklist.json>
//   [{ scheme, route, selector }]
import { launch, newPage, goto, saveJson } from './lib.mjs'
import { readFileSync } from 'node:fs'

const work = JSON.parse(readFileSync(process.argv[2], 'utf8'))

const out = []
const browser = await launch()
try {
  for (const item of work) {
    const page = await newPage(browser, { scheme: item.scheme, width: item.width ?? 1280, height: item.height ?? 900 })
    await goto(page, item.route)
    const r = await page.evaluate((sel) => {
      const el = document.querySelector(sel)
      if (!el) return null
      const parse = (s) => {
        const t = (s ?? '').trim()
        // Chrome resolves color-mix() to `color(srgb r g b / a)` with 0..1 floats
        const srgb = t.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/)
        if (srgb) {
          return {
            rgb: [Number(srgb[1]) * 255, Number(srgb[2]) * 255, Number(srgb[3]) * 255],
            a: srgb[4] === undefined ? 1 : Number(srgb[4]),
          }
        }
        const m = t.match(/[\d.]+/g)
        if (!m) return null
        return { rgb: m.slice(0, 3).map(Number), a: m.length > 3 ? Number(m[3]) : 1 }
      }
      const over = (f, b) => f.rgb.map((c, i) => c * f.a + b[i] * (1 - f.a))
      const lum = (c) => {
        const f = (v) => {
          const s = v / 255
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
        }
        return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
      }
      const ratio = (a, b) => {
        const la = lum(a), lb = lum(b)
        const hi = Math.max(la, lb), lo = Math.min(la, lb)
        return (hi + 0.05) / (lo + 0.05)
      }
      const cs = getComputedStyle(el)
      const fg = parse(cs.color)
      // the element's own background stack, then the ancestors'
      const chain = []
      let n = el
      while (n && n !== document.documentElement) {
        const p = getComputedStyle(n)
        const c = parse(p.backgroundColor)
        if (c && c.a > 0) chain.push(c)
        n = n.parentElement
      }
      const bodyBg = parse(getComputedStyle(document.body).backgroundColor) ?? { rgb: [255, 255, 255], a: 1 }
      let bg = bodyBg.rgb
      for (let i = chain.length - 1; i >= 0; i -= 1) bg = over(chain[i], bg)
      const fgc = fg.a < 1 ? over(fg, bg) : fg.rgb
      const size = parseFloat(cs.fontSize)
      const weight = parseInt(cs.fontWeight, 10) || 400
      const large = size >= 24 || (size >= 18.66 && weight >= 700)
      return {
        color: cs.color,
        bg: `rgb(${bg.map(Math.round).join(',')})`,
        ratio: +ratio(fgc, bg).toFixed(2),
        need: large ? 3 : 4.5,
        size,
        weight,
        text: (el.textContent ?? '').trim().slice(0, 40),
        bgImage: cs.backgroundImage === 'none' ? '' : cs.backgroundImage.slice(0, 30),
        backdrop: cs.backdropFilter,
      }
    }, item.selector)
    if (!r) {
      console.log(`${item.scheme} ${item.route} ${item.selector} NOT FOUND`)
      out.push({ ...item, error: 'not found' })
      await page.context().close()
      continue
    }
    out.push({ ...item, ...r, pass: r.ratio >= r.need })
    console.log(
      `${item.scheme} ${item.route} ${item.selector} "${r.text}" ${r.ratio}:1 need ${r.need} ${r.size}px/${r.weight} fg=${r.color} bg=${r.bg} ${r.ratio >= r.need ? 'PASS' : 'FAIL'}${r.bgImage ? ' img=' + r.bgImage : ''}`,
    )
    await page.context().close()
  }
} finally {
  await browser.close()
}
saveJson('chain-contrast.json', out)