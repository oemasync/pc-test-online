import { describe, expect, it, vi } from 'vitest'
import {
  collectCss,
  downloadHtmlReport,
  escapeHtml,
  inlineFonts,
  snapshotReport,
} from '@/core/htmlReport'
import { detailLabel, detailValueText } from '@/core/reportDetails'

const OPTS = {
  locale: 'en',
  title: 'PC Test — health report — 5 Dec 2026, 10:00',
  footer: 'Exported from PC Test Online · 5 Dec 2026, 10:05 · v0.1.0',
  background: 'rgb(11, 13, 16)',
  color: 'rgb(233, 237, 242)',
  maxWidth: '1200px',
  theme: 'dark',
  fontCss: '@font-face { font-family: X; src: url(data:font/woff2;base64,AAA) format("woff2"); }',
}

function reportPage(): HTMLElement {
  const root = document.createElement('div')
  root.className = 'report-page'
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
    <section class="report-page__score surface">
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

  it('inlineFonts inlines a reachable font and keeps the rule when it cannot', async () => {
    const css = '@font-face { src: url("/fonts/a.woff2") format("woff2"); }'
    const inlined = await inlineFonts(css, async () => 'data:font/woff2;base64,AAA')
    expect(inlined).toContain('data:font/woff2;base64,AAA')
    expect(inlined).not.toContain('/fonts/a.woff2')

    const kept = await inlineFonts(css, async () => null)
    expect(kept).toContain('/fonts/a.woff2')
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
    expect(html).toContain('max-width: 1200px')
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
