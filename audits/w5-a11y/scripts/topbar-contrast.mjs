// Contrast of the shell top bar (backdrop-filter blur over page content) — the
// one place a naive "nearest opaque ancestor" model is wrong.
import { launch, newPage, goto, saveJson } from './lib.mjs'

const out = []
const browser = await launch()
try {
  for (const scheme of ['light', 'dark']) {
    for (const vp of [{ width: 1280, height: 900, tag: '1280' }, { width: 390, height: 844, tag: '390' }]) {
      for (const route of ['/', '/test/keyboard', '/report']) {
        const page = await newPage(browser, { scheme, width: vp.width, height: vp.height })
        await goto(page, route)
        const r = await page.evaluate(() => {
          const parse = (s) => {
            const m = s.match(/[\d.]+/g)
            if (!m) return null
            return { rgb: m.slice(0, 3).map(Number), a: m.length > 3 ? Number(m[3]) : 1 }
          }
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
          const over = (f, b) => f.rgb.map((c, i) => c * f.a + b[i] * (1 - f.a))
          const bodyBg = parse(getComputedStyle(document.body).backgroundColor).rgb
          const bar = document.querySelector('.topbar')
          const barCs = getComputedStyle(bar)
          const barBg = over(parse(barCs.backgroundColor), bodyBg)
          const out = []
          bar.querySelectorAll('*').forEach((el) => {
            const cs = getComputedStyle(el)
            if (cs.display === 'none' || cs.visibility === 'hidden') return
            const t = (el.textContent ?? '').trim()
            if (!t || el.children.length) return
            const r = el.getBoundingClientRect()
            if (r.width <= 1.5 || r.height <= 1.5) return
            const size = parseFloat(cs.fontSize)
            const weight = parseInt(cs.fontWeight, 10) || 400
            const large = size >= 24 || (size >= 18.66 && weight >= 700)
            const need = large ? 3 : 4.5
            const c = ratio(parse(cs.color).rgb, barBg)
            if (c < need) out.push(`${el.tagName.toLowerCase()}.${String(el.className).trim().split(/\s+/).join('.')} "${t.slice(0, 24)}" ${c.toFixed(2)}:1 need ${need} ${size}px/${weight}`)
          })
          return { barBg: barBg.map(Math.round), hits: out }
        })
        out.push({ scheme, vp: vp.tag, route, ...r })
        console.log(scheme, vp.tag, route, 'barBg', r.barBg, 'hits', r.hits.length, r.hits.join(' | '))
        await page.context().close()
      }
    }
  }
} finally {
  await browser.close()
}
saveJson('topbar-contrast.json', out)