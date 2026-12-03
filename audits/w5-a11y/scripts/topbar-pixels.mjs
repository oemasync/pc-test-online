// Real painted-pixel contrast for the top bar: screenshot with Playwright, decode
// the PNG with the stdlib (zlib) and compare the sampled backdrop with the text colour.
import { launch, newPage, goto, saveJson } from './lib.mjs'
import { inflateSync } from 'node:zlib'

function decodePng(buf) {
  let p = 8
  let w = 0, h = 0, bitDepth = 0, colorType = 0
  const idat = []
  while (p < buf.length) {
    const len = buf.readUInt32BE(p)
    const type = buf.toString('ascii', p + 4, p + 8)
    const data = buf.subarray(p + 8, p + 8 + len)
    if (type === 'IHDR') {
      w = data.readUInt32BE(0)
      h = data.readUInt32BE(4)
      bitDepth = data[8]
      colorType = data[9]
    } else if (type === 'IDAT') idat.push(data)
    else if (type === 'IEND') break
    p += 12 + len
  }
  if (bitDepth !== 8) throw new Error(`unsupported bit depth ${bitDepth}`)
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 0 ? 1 : 0
  if (!channels) throw new Error(`unsupported color type ${colorType}`)
  const raw = inflateSync(Buffer.concat(idat))
  const stride = w * channels
  const out = Buffer.alloc(h * stride)
  let prev = Buffer.alloc(stride)
  for (let y = 0; y < h; y += 1) {
    const ft = raw[y * (stride + 1)]
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    const cur = Buffer.alloc(stride)
    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? cur[x - channels] : 0
      const b = prev[x]
      const c = x >= channels ? prev[x - channels] : 0
      let v = line[x]
      if (ft === 1) v = v + a
      else if (ft === 2) v = v + b
      else if (ft === 3) v = v + ((a + b) >> 1)
      else if (ft === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c)
        v = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)
      }
      cur[x] = v & 0xff
    }
    cur.copy(out, y * stride)
    prev = cur
  }
  return { w, h, channels, data: out }
}

function parseColor(s) {
  if (s.startsWith('#')) {
    const h = s.slice(1)
    const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
    return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)]
  }
  const m = s.match(/[\d.]+/g) ?? ['0', '0', '0']
  return m.slice(0, 3).map(Number)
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

const out = []
const browser = await launch()
try {
  for (const scheme of ['light', 'dark']) {
    const page = await newPage(browser, { scheme, width: 1280, height: 900 })
    await goto(page, '/')
    const targets = await page.evaluate(() =>
      [...document.querySelectorAll('.topbar *')]
        .filter((el) => {
          const cs = getComputedStyle(el)
          if (cs.display === 'none' || cs.visibility === 'hidden') return false
          const t = (el.textContent ?? '').trim()
          if (!t || el.children.length) return false
          const r = el.getBoundingClientRect()
          return r.width > 2 && r.height > 2
        })
        .map((el) => {
          const r = el.getBoundingClientRect()
          const cs = getComputedStyle(el)
          return {
            cls: String(el.className),
            text: (el.textContent ?? '').trim().slice(0, 20),
            color: cs.color,
            size: parseFloat(cs.fontSize),
            weight: parseInt(cs.fontWeight, 10) || 400,
            box: [r.left, r.top, r.width, r.height],
          }
        }),
    )
    const png = decodePng(await page.screenshot({ clip: { x: 0, y: 0, width: 1280, height: 90 } }))
    const px = (x, y) => {
      const i = (Math.round(y) * png.w + Math.round(x)) * png.channels
      return [png.data[i], png.data[i + 1], png.data[i + 2]]
    }
    const counts = new Map()
    for (let y = 2; y < 86; y += 1) {
      for (let x = 2; x < 1278; x += 3) {
        const c = px(x, y).join(',')
        counts.set(c, (counts.get(c) ?? 0) + 1)
      }
    }
    const backdrop = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number)
    const hits = []
    for (const t of targets) {
      const [l, tp, w, h] = t.box
      const bg = px(l + 1, tp + 1)
      const c = ratio(parseColor(t.color), bg)
      const large = t.size >= 24 || (t.size >= 18.66 && t.weight >= 700)
      const need = large ? 3 : 4.5
      if (c < need) hits.push(`${t.cls} "${t.text}" ${c.toFixed(2)}:1 need ${need} ${t.size}px/${t.weight} fg=${t.color} bg=rgb(${bg})`)
    }
    out.push({ scheme, backdrop, hits })
    console.log(scheme, 'backdrop', backdrop, 'hits', hits.length)
    for (const h of hits) console.log('   ', h)
    await page.context().close()
  }
} finally {
  await browser.close()
}
saveJson('topbar-pixels.json', out)