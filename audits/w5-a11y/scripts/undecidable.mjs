// Resolve axe's "incomplete" contrast nodes by sampling the real rendered pixels
// BEHIND the glyphs. The glyph pixels are excluded by using a second screenshot
// with the text made transparent: what remains is the true backdrop.
import { launch, newPage, goto, saveJson, MODULES, AXE_SRC } from './lib.mjs'
import { decodePng, parseColor, lum } from './png.mjs'

const ROUTES = [
  ['/', 'overview'],
  ['/kit', 'kit'],
  ['/report', 'report'],
  ['/this-route-does-not-exist', '404'],
  ...MODULES.map((m) => [`/test/${m}`, `test-${m}`]),
]

const contrast = (a, b) => {
  const la = lum(a), lb = lum(b)
  const hi = Math.max(la, lb), lo = Math.min(la, lb)
  return (hi + 0.05) / (lo + 0.05)
}

const out = []
const browser = await launch()
try {
  for (const scheme of ['light', 'dark']) {
    for (const [route, name] of ROUTES) {
      const page = await newPage(browser, { scheme, width: 1280, height: 900 })
      await goto(page, route)
      await page.addScriptTag({ content: AXE_SRC })
      const undec = await page.evaluate(async () => {
        const res = await window.axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] } })
        const nodes = []
        for (const v of res.incomplete) {
          for (const n of v.nodes) {
            const el = document.querySelector(n.target[0])
            if (!el) continue
            const r = el.getBoundingClientRect()
            const cs = getComputedStyle(el)
            nodes.push({
              target: n.target.join(' '),
              text: (el.textContent ?? '').trim().slice(0, 30),
              color: cs.color,
              size: parseFloat(cs.fontSize),
              weight: parseInt(cs.fontWeight, 10) || 400,
              box: [r.left, r.top, r.width, r.height],
            })
          }
        }
        return nodes
      })
      const hits = []
      if (undec.length) {
        // hide every undecidable text node, then shoot: the pixels inside their
        // boxes are now pure backdrop
        await page.evaluate((targets) => {
          targets.forEach((t) => {
            const el = document.querySelector(t.target)
            if (el) el.style.setProperty('color', 'transparent', 'important')
          })
        }, undec)
        const png = decodePng(await page.screenshot())
        const px = (x, y) => {
          const i = (Math.round(y) * png.w + Math.round(x)) * png.channels
          return [png.data[i], png.data[i + 1], png.data[i + 2]]
        }
        for (const t of undec) {
          const [l, tp, w, h] = t.box
          if (w < 3 || h < 3) continue
          const fg = parseColor(t.color)
          // worst case = the backdrop pixel closest in luminance to the text
          let worst = Infinity
          let worstBg = null
          for (let y = tp + 1; y < tp + h - 1; y += 1) {
            for (let x = l + 1; x < l + w - 1; x += 1) {
              if (x < 0 || y < 0 || x >= png.w || y >= png.h) continue
              const bg = px(x, y)
              const c = contrast(fg, bg)
              if (c < worst) {
                worst = c
                worstBg = bg
              }
            }
          }
          const large = t.size >= 24 || (t.size >= 18.66 && t.weight >= 700)
          const need = large ? 3 : 4.5
          if (worst < need) {
            hits.push(
              `${t.target} "${t.text}" worst ${worst.toFixed(2)}:1 need ${need} ${t.size}px/${t.weight} fg=${t.color} bg=rgb(${worstBg})`,
            )
          }
        }
      }
      out.push({ scheme, route, name, undecidable: undec.length, hits })
      console.log(`${scheme} ${route}: ${undec.length} undecidable, ${hits.length} below threshold`)
      for (const h of hits) console.log('   ', h)
      await page.context().close()
    }
  }
} finally {
  await browser.close()
}
saveJson('undecidable-contrast.json', out)