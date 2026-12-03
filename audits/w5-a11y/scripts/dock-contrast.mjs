// Contrast of the fixed dock (translucent + backdrop-filter, teleported outside
// <main>) and the kit page, from real painted pixels.
import { launch, newPage, goto, saveJson } from './lib.mjs'
import { decodePng, parseColor, ratio } from './png.mjs'

const TARGETS = (sel) => (root) => {
  const nodes = [...root.querySelectorAll('*')].filter((el) => {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden') return false
    if (parseFloat(cs.opacity) < 0.99) return false // dimmed preview text is not a live control
    const t = (el.textContent ?? '').trim()
    if (!t || el.children.length) return false
    const r = el.getBoundingClientRect()
    return r.width > 2 && r.height > 2
  })
  return nodes.map((el) => {
    const r = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    return {
      cls: String(el.className).trim().split(/\s+/).join('.'),
      text: (el.textContent ?? '').trim().slice(0, 26),
      color: cs.color,
      size: parseFloat(cs.fontSize),
      weight: parseInt(cs.fontWeight, 10) || 400,
      disabled: el.closest(':disabled') !== null,
      box: [r.left, r.top, r.width, r.height],
    }
  })
}

const out = []
const browser = await launch()
try {
  for (const scheme of ['light', 'dark']) {
    for (const route of ['/test/system', '/kit']) {
      const page = await newPage(browser, { scheme, width: 1280, height: 900 })
      await goto(page, route)
      const sels = route === '/kit' ? ['.kit-page', 'main'] : ['.tl__dock']
      for (const sel of sels) {
        const targets = await page.evaluate((s) => {
          const root = document.querySelector(s)
          if (!root) return []
          return [...root.querySelectorAll('*')]
            .filter((el) => {
              const cs = getComputedStyle(el)
              if (cs.display === 'none' || cs.visibility === 'hidden') return false
              if (parseFloat(cs.opacity) < 0.99) return false // dimmed preview is not a live control
              const t = (el.textContent ?? '').trim()
              if (!t || el.children.length) return false
              const r = el.getBoundingClientRect()
              return r.width > 2 && r.height > 2
            })
            .map((el) => {
              const r = el.getBoundingClientRect()
              const cs = getComputedStyle(el)
              return {
                cls: String(el.className).trim().split(/\s+/).join('.'),
                text: (el.textContent ?? '').trim().slice(0, 26),
                color: cs.color,
                size: parseFloat(cs.fontSize),
                weight: parseInt(cs.fontWeight, 10) || 400,
                disabled: el.closest(':disabled') !== null,
                box: [r.left, r.top, r.width, r.height],
              }
            })
        }, sel)
        if (!targets.length) continue
        const boxes = targets.map((t) => t.box)
        const minX = Math.max(0, Math.floor(Math.min(...boxes.map((b) => b[0]))) - 4)
        const minY = Math.max(0, Math.floor(Math.min(...boxes.map((b) => b[1]))) - 4)
        const maxX = Math.min(1280, Math.ceil(Math.max(...boxes.map((b) => b[0] + b[2]))) + 4)
        const maxY = Math.min(900, Math.ceil(Math.max(...boxes.map((b) => b[1] + b[3]))) + 4)
        const png = decodePng(
          await page.screenshot({ clip: { x: minX, y: minY, width: maxX - minX, height: maxY - minY } }),
        )
        const px = (x, y) => {
          const i = (Math.round(y - minY) * png.w + Math.round(x - minX)) * png.channels
          return [png.data[i], png.data[i + 1], png.data[i + 2]]
        }
        const hits = []
        for (const t of targets) {
          const [l, tp, w, h] = t.box
          const bg = px(l + 1, tp + 1)
          const c = ratio(parseColor(t.color), bg)
          const large = t.size >= 24 || (t.size >= 18.66 && t.weight >= 700)
          const need = large ? 3 : 4.5
          if (c < need) {
            hits.push(
              `${t.cls} "${t.text}" ${c.toFixed(2)}:1 need ${need} ${t.size}px/${t.weight} fg=${t.color} bg=rgb(${bg})${t.disabled ? ' [disabled]' : ''}`,
            )
          }
        }
        out.push({ scheme, route, sel, hits, checked: targets.length })
        console.log(`${scheme} ${route} ${sel}: ${targets.length} nodes, ${hits.length} hits`)
        for (const h of hits) console.log('   ', h)
      }
      await page.context().close()
    }
  }
} finally {
  await browser.close()
}
saveJson('dock-contrast.json', out)