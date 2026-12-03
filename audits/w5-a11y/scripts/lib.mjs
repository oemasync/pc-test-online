// Shared helpers for the w5-a11y audit scripts (plain Node, no Playwright test runner).
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(here, '..', '..', '..')
export const AXE_SRC = readFileSync(path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8')
export const BASE = process.env.AUDIT_BASE ?? 'http://localhost:4203'
export const OUT = path.join(here, '..')

export const MODULES = [
  'keyboard',
  'mouse',
  'gamepad',
  'touch',
  'display',
  'webcam',
  'microphone',
  'speakers',
  'sensors',
  'battery',
  'system',
  'benchmark',
]

export const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa']

export async function launch() {
  const browser = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  })
  return browser
}

export async function newPage(browser, { scheme = 'light', width = 1280, height = 900, reducedMotion, locale } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    colorScheme: scheme,
    ...(reducedMotion ? { reducedMotion } : {}),
  })
  const page = await context.newPage()
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.errors = errors
  if (locale) {
    await page.addInitScript((l) => {
      try {
        localStorage.setItem('pc-test-online:locale', l)
      } catch {
        /* ignore */
      }
    }, locale)
  }
  return page
}

/** Wait until the theme has been applied and every colour transition has settled. */
export async function settle(page) {
  await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') !== null, null, { timeout: 30000 })
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  await page.waitForFunction(
    () => {
      const token = getComputedStyle(document.documentElement).getPropertyValue('--color-text').trim()
      const hex = token.replace('#', '')
      if (hex.length !== 6) return false
      const rgb = `rgb(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)})`
      return getComputedStyle(document.body).color === rgb
    },
    null,
    { timeout: 30000 },
  )
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
}

export async function goto(page, route) {
  await page.goto(BASE + route, { waitUntil: 'load', timeout: 60000 })
  // module pages mount lazily: wait for the h1 or the unsupported skip button
  await Promise.race([
    page.locator('h1').first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {}),
    page.locator('button[data-testid="skip-button"]').first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {}),
  ])
  await settle(page)
}

export async function runAxe(page, tags = TAGS) {
  await page.addScriptTag({ content: AXE_SRC })
  return page.evaluate(async (t) => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: t } })
    return r.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      tags: v.tags,
      nodes: v.nodes.map((n) => ({ target: n.target, html: n.html.slice(0, 300), summary: n.failureSummary })),
    }))
  }, tags)
}

/** Walk `main *` and report layout/overflow problems a vision check would catch. */
export async function layoutAudit(page) {
  return page.evaluate(() => {
    const docW = document.documentElement.clientWidth
    const out = { docW, scrollW: document.documentElement.scrollWidth, overflowX: [], outside: [], clipped: [], contrast: [] }

    const parse = (s) => {
      const m = s.match(/[\d.]+/g)
      if (!m) return null
      const rgb = m.slice(0, 3).map(Number)
      const a = m.length > 3 ? Number(m[3]) : 1
      return { rgb, a }
    }
    const over = (fg, bg) => fg.rgb.map((c, i) => c * fg.a + bg[i] * (1 - fg.a))
    const lum = (rgb) => {
      const c = (v) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * c(rgb[0]) + 0.7152 * c(rgb[1]) + 0.0722 * c(rgb[2])
    }
    const ratio = (a, b) => {
      const la = lum(a)
      const lb = lum(b)
      const hi = Math.max(la, lb)
      const lo = Math.min(la, lb)
      return (hi + 0.05) / (lo + 0.05)
    }
    const bgOf = (el) => {
      // collect backgrounds from the element up, compositing "over" the body colour
      const stack = []
      let n = el
      while (n && n !== document.documentElement) {
        const cs = getComputedStyle(n)
        if (cs.backgroundImage && cs.backgroundImage !== 'none' && /gradient/.test(cs.backgroundImage)) {
          stack.push({ gradient: cs.backgroundImage })
        }
        const c = parse(cs.backgroundColor)
        if (c && c.a > 0) stack.push(c)
        n = n.parentElement
      }
      const base = parse(getComputedStyle(document.body).backgroundColor) ?? { rgb: [255, 255, 255], a: 1 }
      let out = base.rgb
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        const s = stack[i]
        if (s.gradient) continue
        out = over(s, out)
      }
      return { rgb: out, gradient: stack.some((s) => s.gradient) }
    }

    const root = document.body
    root.querySelectorAll('*').forEach((el) => {
      const cs = getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return
      const r = el.getBoundingClientRect()
      if (r.width === 0 && r.height === 0) return
      const label = `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`
      if (r.right > docW + 1 && r.width <= docW) out.overflowX.push(`${label} right=${Math.round(r.right)} > ${docW}`)
      if (r.left < -1 && r.width <= docW) out.outside.push(`${label} left=${Math.round(r.left)}`)
      // clipped leaf text
      if (el.children.length === 0 && (el.textContent ?? '').trim().length > 1) {
        if (cs.display === 'inline') return
        if (el.scrollHeight > el.clientHeight + 1 && cs.overflowY !== 'visible' && r.width > 1 && r.height > 1) {
          out.clipped.push(`${label} scrollH=${el.scrollHeight} clientH=${el.clientHeight}`)
        }
        if (el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible' && cs.textOverflow !== 'ellipsis' && r.width > 1) {
          out.clipped.push(`${label} scrollW=${el.scrollWidth} clientW=${el.clientWidth}`)
        }
      }
      // WCAG contrast for small text
      const text = (el.textContent ?? '').trim()
      // only painted text counts: the .visually-hidden clip is not a contrast
      // failure, and a fully clipped node paints nothing
      const clip = cs.clipPath && cs.clipPath !== 'none'
      const offscreenClip = r.width <= 1.5 || r.height <= 1.5 || clip
      if (text.length > 1 && el.children.length === 0 && !offscreenClip) {
        const fg = parse(cs.color)
        const size = parseFloat(cs.fontSize)
        const weight = parseInt(cs.fontWeight, 10) || 400
        const large = size >= 24 || (size >= 18.66 && weight >= 700)
        if (fg) {
          const bg = bgOf(el)
          const fgc = fg.a < 1 ? over(fg, bg.rgb) : fg.rgb
          const c = ratio(fgc, bg.rgb)
          const need = large ? 3 : 4.5
          if (c < need && !bg.gradient) out.contrast.push(`${label} "${text.slice(0, 40)}" ${c.toFixed(2)}:1 (need ${need}) ${size}px/${weight} ${cs.color} on rgb(${bg.rgb.map(Math.round).join(',')})`)
        }
      }
    })
    out.overflowX = [...new Set(out.overflowX)].slice(0, 25)
    out.outside = [...new Set(out.outside)].slice(0, 25)
    out.clipped = [...new Set(out.clipped)].slice(0, 25)
    out.contrast = [...new Set(out.contrast)].slice(0, 40)
    return out
  })
}

export function saveJson(name, data) {
  const p = path.join(OUT, name)
  writeFileSyncSafe(p, JSON.stringify(data, null, 2))
  return p
}

import { writeFileSync } from 'node:fs'
function writeFileSyncSafe(p, s) {
  writeFileSync(p, s)
}