import { describe, expect, it, vi } from 'vitest'
import { escapeHtml, renderHtmlReport, downloadHtmlReport } from '@/core/htmlReport'
import { detailLabel, detailValueText } from '@/core/reportDetails'
import { buildReportV2 } from '@/core/report'
import { start, pass } from '@/core/results'

describe('htmlReport', () => {
  it('escapeHtml covers all', () => {
    expect(escapeHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;')
  })

  it('escapeHtml undefined', () => {
    expect(escapeHtml(undefined)).toBe('')
  })

  it('renderHtmlReport produces standalone doc', async () => {
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2('desktop')
    const t = (k: string) => k
    const html = renderHtmlReport(report, t, 'en')
    expect(html).toContain('<!doctype html>')
    expect(html).toContain('<meta charset')
    expect(html).toContain('<style>')
    expect(html).not.toContain('<script')
    expect(html).toContain('#0b0d10')
  })

  it('renderHtmlReport null env no metrics', async () => {
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2('desktop')
    report.environment = null
    report.results[0]!.metrics = undefined
    const t = (k: string) => k
    const html = renderHtmlReport(report, t, 'en')
    expect(html).toContain('<!doctype html>')
  })

  it('renderHtmlReport no-data branch', async () => {
    const report = await buildReportV2('desktop')
    report.score = {
      score: null,
      grade: null,
      passed: 0,
      failed: 0,
      skipped: 0,
      untested: report.score.total,
      total: report.score.total,
    }
    const t = (k: string) => k
    const html = renderHtmlReport(report, t, 'en')
    expect(html).toContain('no-data')
  })

  it('renderHtmlReport tones and metrics', async () => {
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2('desktop')
    report.createdAt = 'not-a-date'
    report.results[0]!.metrics = [
      { key: 'a', labelKey: 'tests.keyboard.metrics.a', value: 1, tone: 'success' },
      { key: 'b', labelKey: 'tests.keyboard.metrics.b', value: 2, tone: 'danger' },
      { key: 'c', labelKey: 'tests.keyboard.metrics.c', value: 3, tone: 'warning' },
      { key: 'd', labelKey: 'tests.keyboard.metrics.d', value: 4, tone: 'info' },
      { key: 'e', labelKey: 'tests.keyboard.metrics.e', value: 5, tone: 'neutral', unit: 'ms' },
      { key: 'f', labelKey: 'tests.keyboard.metrics.f', value: 'x' },
    ]
    report.results[0]!.note = 'note'
    const t = (k: string) => k
    const html = renderHtmlReport(report, t, 'en')
    expect(html).toContain('note')
    expect(html).toContain('ms')
  })

  /* ---------- V1: details render in the HTML export ---------- */
  it('renders details as a labelled key/value list', async () => {
    start('keyboard')
    pass('keyboard', { keysTested: 12, coveragePct: 11.5, physical: true, preset: 'ansi' })
    const report = await buildReportV2('desktop')
    const t = (k: string) => (k === 'report.detailsTitle' ? 'Details' : k)
    const html = renderHtmlReport(report, t, 'en')
    expect(html).toContain('Details')
    expect(html).toContain('<td>Keys Tested</td>')
    expect(html).toContain('<td>12</td>')
    // 11.5 keeps one fraction digit (>=10 uses one)
    expect(html).toContain('<td>11.5</td>')
    expect(html).toContain('<td>Yes</td>')
    // strings keep their own casing
    expect(html).toContain('<td>ansi</td>')
  })

  it('escapes detail labels and values', async () => {
    start('keyboard')
    pass('keyboard', { note: '<script>alert(1)</script>' })
    const report = await buildReportV2('desktop')
    const html = renderHtmlReport(report, (k) => k, 'en')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).not.toContain('<script>alert(1)</script>')
  })

  it('caps the details table at eight rows', async () => {
    start('keyboard')
    const details: Record<string, string | number> = {}
    for (let i = 0; i < 12; i++) details[`key${i}`] = i
    pass('keyboard', details)
    const report = await buildReportV2('desktop')
    const html = renderHtmlReport(report, (k) => k, 'en')
    expect(html.match(/<tr><td>/g)?.length).toBe(8)
  })

  it('omits the details table when there are no details', async () => {
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2('desktop')
    const t = (k: string) => (k === 'report.detailsTitle' ? 'Details' : k)
    const html = renderHtmlReport(report, t, 'en')
    // the CSS block always carries the rule; the body must not carry the table
    expect(html.split('<body>')[1]).not.toContain('details-title')
  })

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
    // >=10 keeps one fraction digit
    expect(detailValueText(11.55, 'en')).toBe('11.6')
    expect(detailValueText(true, 'en', (k) => (k === 'testLayout.yes' ? 'Yes' : k))).toBe('Yes')
    expect(detailValueText(false, 'en', (k) => (k === 'testLayout.no' ? 'No' : k))).toBe('No')
    expect(detailValueText('  ', 'en')).toBe('—')
    expect(detailValueText('ansi', 'en')).toBe('ansi')
  })

  it('downloadHtmlReport triggers download', async () => {
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2('desktop')
    const t = (k: string) => k
    const click = vi.fn()
    const anchor = { href: '', download: '', click } as unknown as HTMLAnchorElement
    const createSpy = vi.spyOn(document, 'createElement').mockReturnValue(anchor)
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => anchor)
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => anchor)
    const createObjectURL = vi.fn(() => 'blob:url')
    const revokeObjectURL = vi.fn()
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = revokeObjectURL
    downloadHtmlReport(report, t, 'en')
    expect(createSpy).toHaveBeenCalledWith('a')
    expect(anchor.download).toContain('.html')
    expect(click).toHaveBeenCalled()
    createSpy.mockRestore()
  })
})
describe('htmlReport extra2', () => {
  it('undefined times', async () => {
    const { start, pass } = await import('@/core/results')
    const { buildReportV2 } = await import('@/core/report')
    const { renderHtmlReport } = await import('@/core/htmlReport')
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2('desktop')
    const r = report.results[0] as { activeMs?: number; durationMs?: number }
    delete r.activeMs
    delete r.durationMs
    const t = (k: string) => k
    const html = renderHtmlReport(report, t, 'en')
    expect(html).toContain('<!doctype html>')
  })
})
