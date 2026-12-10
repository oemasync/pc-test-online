import { describe, expect, it, vi } from 'vitest'
import {
  collectCss,
  collectCssSheets,
  downloadHtmlReport,
  escapeHtml,
  fetchFontData,
  inlineFonts,
  snapshotReport,
  stripFontFaces,
  type CssSheet,
} from '@/core/htmlReport'
import { detailLabel, detailValueText } from '@/core/reportDetails'

const OPTS = {
  locale: 'en',
  title: 'PC Test — health report — 5 Dec 2026, 10:00',
  footer: 'Exported from PC Test Online · 5 Dec 2026, 10:05 · v0.1.0',
  background: 'rgb(11, 13, 16)',
  color: 'rgb(233, 237, 242)',
  maxWidth: '1140px',
  padding: '24px',
  theme: 'dark',
  fontCss: '@font-face { font-family: X; src: url(data:font/woff2;base64,AAA) format("woff2"); }',
}

function reportPage(): HTMLElement {
  const root = document.createElement('div')
  root.className = 'report-page'
  // Real Vue output carries the scope id the scoped styles key on.
  root.setAttribute('data-v-ad4d479e', '')
  root.innerHTML = `
    <header class="report-page__header">
      <h1 class="report-page__title">Your PC health report</h1>
      <p class="report-page__date">5 Dec 2026, 10:00</p>
      <div class="report-page__actions" data-export="omit">
        <button data-testid="report-download">Download</button>
        <button data-testid="report-share">Share</button>
      </div>
      <div class="report-page__share-url" data-export="omit">
        <input type="text" readonly value="https://example.test/s/abc" />
      </div>
    </header>
    <section class="report-page__score surface" onclick="void 0">
      <svg class="score-hero__gauge-svg" role="img" aria-label="Score">
        <circle class="score-hero__gauge-track" cx="100" cy="100" r="91" />
      </svg>
      <div class="score-hero__gauge-value">87</div>
    </section>
    <section class="report-page__results">
      <div class="results-grid">
        <article class="surface worker">
          <header class="worker__head">
            <h3 class="worker__title">Keyboard Test</h3>
            <span class="kit-status-badge">Passed</span>
          </header>
          <div class="worker__body">
            <dl class="readings">
              <div class="readings__row">
                <dt class="readings__label">Keys tested</dt>
                <dd class="readings__value">104</dd>
              </div>
            </dl>
          </div>
          <footer class="worker__foot" data-export="omit">
            <a class="worker__open" href="/test/keyboard">Open test →</a>
          </footer>
        </article>
        <article class="surface worker">
          <header class="worker__head">
            <h3 class="worker__title">Display Test</h3>
            <span class="kit-status-badge">Failed</span>
          </header>
          <div class="worker__note"><div class="kit-callout">2 defects marked</div></div>
        </article>
      </div>
    </section>
    <section class="report-page__history">
      <div class="section-head">
        <h2 class="section-title">History <span class="count">1</span></h2>
        <button class="section-head__action" data-export="omit">Clear</button>
      </div>
      <div class="surface table">
        <div class="table__row table__row--history">
          <span class="table__label">5 Dec 2026, 09:00</span>
          <span class="table__value">80</span>
          <button class="table__remove" data-export="omit" aria-label="Remove">x</button>
        </div>
      </div>
    </section>
    <div class="reset-dialog-overlay" data-export="omit"></div>
    <div class="reset-dialog surface" data-export="omit" role="dialog">
      <button data-testid="reset-confirm">Reset</button>
    </div>
  `
  document.body.appendChild(root)
  return root
}

describe('htmlReport snapshot', () => {
  it('escapeHtml covers the metacharacters', () => {
    expect(escapeHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;')
    expect(escapeHtml(undefined)).toBe('')
  })

  it('collectCss returns the text of every readable sheet', () => {
    const style = document.createElement('style')
    style.textContent = '.report-page { max-width: 1200px; }'
    document.head.appendChild(style)
    expect(collectCss(document)).toContain('.report-page')
    style.remove()
  })

  it('collectCssSheets dedupes a sheet listed twice under one href', () => {
    const sheet = { href: 'https://cdn.test/app.css', cssRules: [0] }
    const doc = { styleSheets: [sheet, sheet], baseURI: 'https://cdn.test/' } as unknown as Document
    expect(collectCssSheets(doc)).toHaveLength(1)
  })

  it('stripFontFaces removes the raw faces the inlined set replaces', () => {
    const css =
      'a { color: red; }\n@font-face { font-family: "Inter Variable"; src: url("/f.woff2"); }\nb { color: blue; }'
    const out = stripFontFaces(css)
    expect(out).not.toContain('@font-face')
    expect(out).not.toContain('/f.woff2')
    expect(out).toContain('a { color: red; }')
    expect(out).toContain('b { color: blue; }')
  })

  it('the document carries each font face once, with its data URL', () => {
    const root = reportPage()
    const style = document.createElement('style')
    style.textContent =
      '@font-face { font-family: "Inter Variable"; src: url("/fonts/a.woff2"); }\n.worker { color: red; }'
    document.head.appendChild(style)
    const html = snapshotReport(root, document, {
      ...OPTS,
      fontCss:
        '@font-face { font-family: "Inter Variable"; src: url("data:font/woff2;base64,ZZZ"); }',
    })
    // The inlined set is the only @font-face in the file: the raw rule from the
    // page stylesheet is stripped, not repeated.
    expect(html.match(/@font-face/g)).toHaveLength(1)
    expect(html).toContain('data:font/woff2;base64,ZZZ')
    expect(html).not.toContain('/fonts/a.woff2')
    expect(html).toContain('.worker { color: red; }')
    style.remove()
    root.remove()
  })

  it('collectCssSheets drops a second sheet carrying the same rules', () => {
    const rules = [0]
    const doc = {
      styleSheets: [
        { href: 'https://cdn.test/a.css', cssRules: rules },
        { href: 'https://cdn.test/b.css', cssRules: rules },
      ],
      baseURI: 'https://cdn.test/',
    } as unknown as Document
    expect(collectCssSheets(doc)).toHaveLength(1)
  })

  it('collectCssSheets keeps two inline sheets that differ', () => {
    const a = document.createElement('style')
    a.textContent = '.dedupe-probe { color: red; }'
    const b = document.createElement('style')
    b.textContent = '.dedupe-probe { color: blue; }'
    document.head.append(a, b)
    const sheets = collectCssSheets(document).filter((s) => s.css.includes('.dedupe-probe'))
    expect(sheets).toHaveLength(2)
    a.remove()
    b.remove()
  })

  it('adds no wrapper box so the clone and footer share one left edge', () => {
    const root = reportPage()
    const html = snapshotReport(root, document, OPTS)
    // The wrapper adds no box: the clone keeps the page container's own
    // max-width/padding and the footer reuses that class, so both share one
    // left edge at any viewport.
    expect(html).toContain('.report-export { max-width: none; margin: 0; padding: 0; }')
    // The footer carries the clone's data-v-* scope id, otherwise the scoped
    // `.report-page` rule never matches it and it loses the container padding.
    expect(html).toMatch(/class="report-page report-export__footer" data-v-[^>]*>/)
    expect(html).toContain('.report-export__footer { margin-top: 32px;')
    root.remove()
  })

  it('keeps the profile line the page header renders', () => {
    const root = reportPage()
    const profile = document.createElement('span')
    profile.className = 'report-page__profile'
    profile.textContent = 'Phone check'
    root.querySelector('.report-page__date')!.appendChild(profile)
    const html = snapshotReport(root, document, OPTS)
    expect(html).toContain('report-page__profile')
    expect(html).toContain('Phone check')
    root.remove()
  })

  it('collectCss skips a sheet it cannot read', () => {
    // A cross-origin sheet throws on cssRules; the exporter must skip it
    // rather than produce a broken file. A stand-in document keeps the real
    // stylesheet list untouched.
    const unreadable = {
      styleSheets: [
        {
          get cssRules(): CSSRuleList {
            throw new Error('cross-origin')
          },
        },
      ],
    } as unknown as Document
    expect(collectCss(unreadable)).toBe('')
  })

  const face = (family: string, url: string) =>
    `@font-face { font-family: "${family}"; src: url("${url}") format("woff2"); }`

  it('inlineFonts resolves a relative url against the sheet href and embeds it', async () => {
    const sheets: CssSheet[] = [
      {
        css: face('Inter Variable', './assets/inter-latin.woff2'),
        base: 'https://cdn.test/pc-test-online/assets/index.css',
      },
    ]
    const seen: string[] = []
    const out = await inlineFonts(sheets, async (url) => {
      seen.push(url)
      return 'data:font/woff2;base64,AAA'
    })
    expect(seen).toEqual(['https://cdn.test/pc-test-online/assets/assets/inter-latin.woff2'])
    expect(out).toContain('data:font/woff2;base64,AAA')
    expect(out).not.toContain('.woff2')
  })

  it('inlineFonts keeps the rule when the fetch fails', async () => {
    const sheets: CssSheet[] = [
      { css: face('Inter Variable', '/fonts/a.woff2'), base: 'http://localhost/' },
    ]
    const kept = await inlineFonts(sheets, async () => null)
    expect(kept).toContain('/fonts/a.woff2')
  })

  it('inlineFonts drops the faces for families the page does not render with', async () => {
    const sheets: CssSheet[] = [
      {
        css: [
          face('Inter Variable', '/fonts/a.woff2'),
          face('JetBrains Mono Variable', '/fonts/b.woff2'),
          face('Noto Sans', '/fonts/n.woff2'),
        ].join('\n'),
        base: 'http://localhost/',
      },
    ]
    const seen: string[] = []
    const out = await inlineFonts(sheets, async (url) => {
      seen.push(url)
      return `data:font/woff2;base64,${url}`
    })
    expect(seen).toHaveLength(2)
    expect(seen.some((u) => u.endsWith('/fonts/n.woff2'))).toBe(false)
    expect(out).not.toContain('Noto Sans')
    expect(out).toContain('data:font/woff2')
  })

  it('exports the report content with no interactive chrome', () => {
    const root = reportPage()
    const html = snapshotReport(root, document, OPTS)

    expect(html).toContain('<!doctype html>')
    expect(html).toContain('<html lang="en" data-theme="dark">')
    expect(html).toContain('Your PC health report')
    expect(html).toContain('5 Dec 2026, 10:00')
    expect(html).toContain('score-hero__gauge-svg')
    expect(html).toContain('87')
    expect(html).toContain('Keyboard Test')
    expect(html).toContain('Passed')
    expect(html).toContain('Display Test')
    expect(html).toContain('Failed')
    expect(html).toContain('Keys tested')
    expect(html).toContain('104')
    expect(html).toContain('History')
    expect(html).toContain('Exported from PC Test Online')

    expect(html).not.toContain('<script')
    expect(html).not.toContain('data-export="omit"')
    expect(html).not.toContain('report-download')
    expect(html).not.toContain('report-share')
    expect(html).not.toContain('<input')
    expect(html).not.toContain('<button')
    expect(html).not.toContain('onclick=')
    expect(html).not.toContain('reset-dialog')
    root.remove()
  })

  it('carries the theme and the page stylesheets into the document', () => {
    const root = reportPage()
    const style = document.createElement('style')
    style.textContent = '.worker { border-radius: 12px; }'
    document.head.appendChild(style)
    const html = snapshotReport(root, document, { ...OPTS, theme: 'light' })
    expect(html).toContain('data-theme="light"')
    expect(html).toContain('color-scheme: light')
    expect(html).toContain('.worker { border-radius: 12px; }')
    style.remove()
    root.remove()
  })

  it('replaces every canvas with a png data URL image', () => {
    const root = reportPage()
    const canvas = document.createElement('canvas')
    canvas.setAttribute('aria-label', 'Frame graph')
    canvas.style.width = '220px'
    canvas.style.height = '56px'
    vi.spyOn(canvas, 'toDataURL').mockReturnValue('data:image/png;base64,ZZZ')
    root.querySelector('.report-page__results')!.appendChild(canvas)

    const html = snapshotReport(root, document, OPTS)
    expect(html).toContain('<img')
    expect(html).toContain('src="data:image/png;base64,ZZZ"')
    expect(html).toContain('alt="Frame graph"')
    expect(html).not.toContain('<canvas')
    root.remove()
  })

  it('survives a canvas it cannot read', () => {
    const root = reportPage()
    const tainted = document.createElement('canvas')
    tainted.setAttribute('aria-label', 'Tainted')
    root.querySelector('.report-page__results')!.appendChild(tainted)
    vi.spyOn(tainted, 'toDataURL').mockImplementation(() => {
      throw new Error('tainted')
    })

    const html = snapshotReport(root, document, OPTS)
    expect(html).not.toContain('<canvas')
    expect(html).toContain('alt="Tainted"')
    root.remove()
  })

  it('fetchFontData returns null for a failed or unreadable font', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    fetchSpy.mockResolvedValueOnce(new Response('', { status: 404 }))
    await expect(fetchFontData('/fonts/missing.woff2')).resolves.toBeNull()

    fetchSpy.mockRejectedValueOnce(new Error('offline'))
    await expect(fetchFontData('/fonts/a.woff2')).resolves.toBeNull()
    fetchSpy.mockRestore()
  })

  it('fetchFontData turns a readable font into a data URL', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), { status: 200 }))
    const data = await fetchFontData('/fonts/a.woff2')
    expect(data).toMatch(/^data:/)
    fetchSpy.mockRestore()
  })

  it('inlineFonts leaves data URLs alone and handles quoted url forms', async () => {
    const css = [
      '@font-face { font-family: "Inter Variable"; src: url(data:font/woff2;base64,KKK) format("woff2"); }',
      '@font-face { font-family: "Inter Variable"; src: url(\'/fonts/b.woff2\') format("woff2"); }',
      '@font-face { font-family: "Inter Variable"; src: url("/fonts/c.woff2") format("woff2"); }',
    ].join('\n')
    const seen: string[] = []
    const out = await inlineFonts([{ css, base: 'http://localhost/' }], async (url) => {
      seen.push(url)
      return 'data:font/woff2;base64,ZZZ'
    })
    expect(out).toContain('data:font/woff2;base64,KKK')
    expect(out).not.toContain('/fonts/b.woff2')
    expect(out).not.toContain('/fonts/c.woff2')
    expect(seen).toHaveLength(2)
  })

  it('collectCss tolerates a sheet with no readable rules', () => {
    const empty = { styleSheets: [{ cssRules: null }] } as unknown as Document
    expect(collectCss(empty)).toBe('')
  })

  it('omits the theme attribute and the font css when there is none', () => {
    const root = reportPage()
    const html = snapshotReport(root, document, { ...OPTS, theme: null, fontCss: undefined })
    expect(html).toContain('<html lang="en">')
    expect(html).toContain('color-scheme: dark')
    root.remove()
  })

  it('drops a top-level Vue comment anchor from the clone', () => {
    const root = reportPage()
    root.appendChild(document.createComment('v-if'))
    const html = snapshotReport(root, document, OPTS)
    expect(html).not.toContain('v-if')
    root.remove()
  })

  it('fetchFontData yields null when the reader returns no string', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(new Uint8Array([1]), { status: 200 }))
    class OddReader {
      result: ArrayBuffer | null = new ArrayBuffer(0)
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      readAsDataURL(): void {
        this.onload?.()
      }
    }
    const original = globalThis.FileReader
    globalThis.FileReader = OddReader as unknown as typeof FileReader
    await expect(fetchFontData('/fonts/a.woff2')).resolves.toBeNull()
    globalThis.FileReader = original
    fetchSpy.mockRestore()
  })

  it('downloadHtmlReport builds an html blob and clicks a temporary anchor', async () => {
    const root = reportPage()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

    await downloadHtmlReport(root, document, OPTS)
    // revokeObjectURL is deferred a tick so the download can start first.
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(create).toHaveBeenCalled()
    const blob = create.mock.calls[0]![0] as Blob
    expect(blob.type).toBe('text/html')
    expect(click).toHaveBeenCalled()
    expect(revoke).toHaveBeenCalled()
    root.remove()
  })
})

describe('reportDetails helpers used by the page and the export', () => {
  it('detailLabel humanises camelCase keys', () => {
    expect(detailLabel('keysTested')).toBe('Keys Tested')
    expect(detailLabel('coveragePct')).toBe('Coverage Pct')
    expect(detailLabel('screen_width')).toBe('Screen width')
    expect(
      detailLabel('keysTested', (k) => (k === 'report.details.keysTested' ? 'Teclas' : k)),
    ).toBe('Teclas')
  })

  it('detailValueText formats numbers, booleans and blanks', () => {
    expect(detailValueText(1234567, 'en')).toBe('1,234,567')
    expect(detailValueText(11.55, 'en')).toBe('11.6')
    expect(detailValueText(true, 'en', (k) => (k === 'testLayout.yes' ? 'Yes' : k))).toBe('Yes')
    expect(detailValueText(false, 'en', (k) => (k === 'testLayout.no' ? 'No' : k))).toBe('No')
    expect(detailValueText('  ', 'en')).toBe('—')
    expect(detailValueText('ansi', 'en')).toBe('ansi')
  })
})
