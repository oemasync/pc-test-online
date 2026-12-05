import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/* `?raw` resolves to an empty string for .css in this vitest setup, so the
   sources are read the way the other view tests do it. */
const tokensCss = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8')
const gaugeSrc = readFileSync(resolve(process.cwd(), 'src/ui/kit/KitGauge.vue'), 'utf8')
const meterSrc = readFileSync(resolve(process.cwd(), 'src/ui/kit/KitMeter.vue'), 'utf8')
const ringSrc = readFileSync(resolve(process.cwd(), 'src/ui/kit/KitRing.vue'), 'utf8')
const sparklineSrc = readFileSync(resolve(process.cwd(), 'src/ui/kit/KitSparkline.vue'), 'utf8')
const kitPageSrc = readFileSync(resolve(process.cwd(), 'src/views/KitPage.vue'), 'utf8')

/* ---------- contrast helpers (WCAG 2.x relative luminance) ---------- */

type Rgb = [number, number, number]

function parseHex(hex: string): Rgb {
  const h = hex.trim().replace(/^#/, '')
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb
}

function channel(c: number): number {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

function luminance([r, g, b]: Rgb): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(a: string, b: string): number {
  const la = luminance(parseHex(a))
  const lb = luminance(parseHex(b))
  const [hi, lo] = la > lb ? [la, lb] : [lb, la]
  return (hi + 0.05) / (lo + 0.05)
}

/** Composite an rgba() foreground over an opaque hex backdrop. */
function over(fg: Rgb, bg: Rgb, alpha: number): Rgb {
  return fg.map((c, i) => Math.round(alpha * c + (1 - alpha) * bg[i]!)) as Rgb
}

function rgbToHex([r, g, b]: Rgb): string {
  return '#' + [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')
}

/* ---------- tokens.css parsing ---------- */

/**
 * The block whose selector list contains `at` (e.g. "[data-theme='light']").
 * A selector may be a group — dark is `:root, [data-theme='dark']` — so the
 * whole selector list is matched, not just its first clause.
 */
function blockFor(at: string): string {
  const blocks = tokensCss.match(/[^{}]+\{[^{}]*\}/g) ?? []
  const block = blocks.find((b) => (b.split('{')[0] ?? '').includes(at))
  if (!block) throw new Error(`no block matching ${at} in tokens.css`)
  return block
}

/** The value of `--name` inside the block whose selector contains `at`. */
function tokenInBlock(name: string, at: string): string {
  const m = new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(blockFor(at))
  if (!m) throw new Error(`${name} not found in the ${at} block`)
  return m[1]!.trim()
}

/** Parse one `rgba(r, g, b, a)` declaration. */
function parseRgba(text: string): { rgb: Rgb; alpha: number } | null {
  const m = /rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)/.exec(text)
  if (!m) return null
  return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])], alpha: Number(m[4]) }
}

const THEMES = ['light', 'dark'] as const

/** The opaque backdrops a graphic can sit on in a theme: bg, every surface, and
 *  the warning-soft tint composited over the page background. */
function backdrops(theme: string): { name: string; hex: string }[] {
  const bg = tokenInBlock('--color-bg', theme)
  const surfaces = [1, 2, 3, 4].map((n) => tokenInBlock(`--color-surface-${n}`, theme))
  const out = [
    { name: '--color-bg', hex: bg },
    ...surfaces.map((hex, i) => ({ name: `--color-surface-${i + 1}`, hex })),
  ]
  // The warning-soft tint is the backdrop the warning badges/callouts sit on.
  // Look it up by NAME: picking "the first rgba() in the block" would silently
  // grab some other translucent token (accent-soft, overlay, a grid line) and
  // the contrast pin would be measuring the wrong backdrop.
  const soft = tokenInBlock('--color-warning-soft', theme)
  const tint = parseRgba(soft)
  if (!tint) throw new Error(`--color-warning-soft in ${theme} is not an rgba(): ${soft}`)
  out.push({
    name: 'warning-soft tint on bg',
    hex: rgbToHex(over(tint.rgb, parseHex(bg), tint.alpha)),
  })
  return out
}

describe('tokens.css', () => {
  it('has no self-referential alias (cycle)', () => {
    const selfRef = /--([a-zA-Z0-9-]+)\s*:\s*var\(\s*--\1\s*\)/g
    const matches = tokensCss.match(selfRef)
    expect(matches).toBeNull()
  })

  it('defines --color-warning-fill in both themes', () => {
    for (const theme of THEMES) {
      expect(tokenInBlock('--color-warning-fill', theme), `${theme} block`).toMatch(
        /^#[0-9a-fA-F]{6}$/,
      )
    }
  })
})

describe('--color-warning-fill (K6): the graphic tone for warning fills', () => {
  // A graphic (meter fill, gauge arc, ring stroke, sparkline stroke, dot) must
  // clear 3:1 against what it is drawn on. Text uses --color-warning instead.
  const MIN_GRAPHIC = 3
  const MIN_TEXT = 4.5

  for (const theme of THEMES) {
    it(`clears ${MIN_GRAPHIC}:1 against every ${theme} backdrop`, () => {
      const fill = tokenInBlock('--color-warning-fill', theme)
      const results = backdrops(theme).map((b) => ({
        backdrop: b.name,
        hex: b.hex,
        ratio: Number(contrast(fill, b.hex).toFixed(2)),
      }))
      const failing = results.filter((r) => r.ratio < MIN_GRAPHIC)
      // the measured ratios ride in the assertion message, so a token change
      // shows every ratio on failure without the test printing anything
      const measured = results.map((r) => `${r.backdrop}(${r.hex})=${r.ratio}:1`).join(', ')
      expect(
        failing,
        `--color-warning-fill ${fill} below ${MIN_GRAPHIC}:1 in ${theme} — measured: ${measured}`,
      ).toEqual([])
    })

    it(`keeps the text tone --color-warning at 4.5:1 for text in ${theme}`, () => {
      // The two tones have different jobs: --color-warning is text (4.5:1) and
      // --color-warning-fill is graphics (3:1). They are separate tokens even
      // where dark happens to give them the same hex, so each is pinned against
      // its own threshold rather than against the other.
      const text = tokenInBlock('--color-warning', theme)
      const failing = backdrops(theme)
        .map((b) => ({ backdrop: b.name, ratio: Number(contrast(text, b.hex).toFixed(2)) }))
        .filter((r) => r.ratio < MIN_TEXT)
      expect(
        failing,
        `--color-warning ${text} below ${MIN_TEXT}:1 for text in ${theme}: ${JSON.stringify(failing)}`,
      ).toEqual([])
    })
  }

  /* The kit's warning graphics must consume this token — not --color-warning
     and not a hard-coded hex. */
  const GRAPHIC_SOURCES = [
    { component: 'KitGauge', src: gaugeSrc },
    { component: 'KitMeter', src: meterSrc },
    { component: 'KitRing', src: ringSrc },
    { component: 'KitSparkline', src: sparklineSrc },
  ] as const

  for (const { component, src } of GRAPHIC_SOURCES) {
    it(`${component} draws its warning tone from --color-warning-fill`, () => {
      expect(src, `${component} must reference --color-warning-fill`).toContain(
        'var(--color-warning-fill)',
      )
      // ...and must not send the `warning` tone to the text token instead
      expect(src, `${component} must not map warning to --color-warning`).not.toContain(
        `warning: 'var(--color-warning)'`,
      )
    })
  }

  it('the kit page renders a warning-toned gauge, meter, ring and sparkline', () => {
    // Otherwise the token is only ever painted by components no page renders.
    // Each of the four appears on /kit with a warning zone or tone.
    const warningZones = /tone:\s*'warning'/.test(kitPageSrc)
    expect(warningZones, 'kit page needs a warning zone for the meter and gauge').toBe(true)
    for (const tag of ['KitMeter', 'KitGauge', 'KitRing', 'KitSparkline']) {
      expect(kitPageSrc, `kit page must render ${tag}`).toContain(`<${tag}`)
    }
  })
})
