// Per-route painted-pixel contrast over the whole viewport (text only), light+dark.
// Skips nodes whose backdrop is a gradient (a gradient needs per-glyph sampling).
import { launch, newPage, goto, saveJson, MODULES } from './lib.mjs'
import { decodePng, parseColor, ratio } from './png.mjs'

const ROUTES = [
  ['/', 'overview'],
  ['/kit', 'kit'],
  ['/report', 'report'],
  ['/this-route-does-not-exist', '404'],
  ...MODULES.map((m) => [`/test/${m}`, `test-${m}`]),
]

const out = []
const browser = await launch()
try {
  for (const scheme of ['light', 'dark']) {
    for (const [route, name] of ROUTES) {
      const page = await newPage(browser, { scheme, width: 1280, height: 900 })
      await goto(page, route)
      const vw = 1280, vh = 900
      const targets = await page.evaluate(() => {
        const nodes = [...document.querySelectorAll('body *')].filter((el) => {
          const cs = getComputedStyle(el)
          if (cs.display === 'none' || cs.visibility === 'hidden') return false
          if (parseFloat(cs.opacity) < 0.99) return false
          if (cs.clipPath && cs.clipPath !== 'none') return false
          const t = (el.textContent ?? '').trim()
          if (t.length < 2 || el.children.length) return false
          const r = el.getBoundingClientRect()
          if (r.width <= 2 || r.height <= 2) return false
          if (r.top > window.innerHeight || r.bottom < 0) return false
          // a gradient behind the text needs per-glyph sampling; skip it here
          let n = el
          while (n && n !== document.documentElement) {
            const p = getComputedStyle(n)
            if (p.backgroundImage && /gradient/.test(p.backgroundImage)) return false
            n = n.parentElement
          }
          return true
        })
        return nodes.map((el) => {
          const r = el.getBoundingClientRect()
          const cs = getComputedStyle(el)
          return {
            cls: String(el.className).trim().split(/\s+/).slice(0, 3).join('.'),
            tag: el.tagName.toLowerCase(),
            text: (el.textContent ?? '').trim().slice(0, 28),
            color: cs.color,
            size: parseFloat(cs.fontSize),
            weight: parseInt(cs.fontWeight, 10) || 400,
            box: [r.left, r.top, r.width, r.height],
            disabled: el.closest(':disabled') !== null,
          }
        })
      })
      const hits = []
      if (targets.length) {
        const png = decodePng(await page.screenshot())
        const px = (x, y) => {
          const i = (Math.round(y) * png.w + Math.round(x)) * png.channels
          return [png.data[i], png.data[i + 1], png.data[i + 2]]
        }
        for (const t of targets) {
          const [l, tp, w, h] = t.box
          const bg = px(l + 1, tp + 1)
          const c = ratio(parseColor(t.color), bg)
          const large = t.size >= 24 || (t.size >= 18.66 && t.weight >= 700)
          const need = large ? 3 : 4.5
          if (c < need) {
            hits.push(
              `${t.tag}.${t.cls} "${t.text}" ${c.toFixed(2)}:1 need ${need} ${t.size}px/${t.weight} fg=${t.color} bg=rgb(${bg})${t.disabled ? ' [disabled]' : ''}`,
            )
          }
        }
      }
      out.push({ scheme, route, name, checked: targets.length, hits })
      console.log(`${scheme} ${route}: ${targets.length} text nodes, ${hits.length} hits`)
      for (const h of hits) console.log('   ', h)
      await page.context().close()
    }
  }
} finally {
  await browser.close()
}
saveJson('pixel-contrast.json', out)