import { describe, expect, it, vi } from 'vitest'
import { escapeHtml, renderHtmlReport, downloadHtmlReport } from '@/core/htmlReport'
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
    const report = await buildReportV2()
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
    const report = await buildReportV2()
    report.environment = null
    report.results[0]!.metrics = undefined
    const t = (k: string) => k
    const html = renderHtmlReport(report, t, 'en')
    expect(html).toContain('<!doctype html>')
  })

  it('renderHtmlReport no-data branch', async () => {
    const report = await buildReportV2()
    report.score = { score: null, grade: null, passed: 0, failed: 0, skipped: 0, untested: report.score.total, total: report.score.total }
    const t = (k: string) => k
    const html = renderHtmlReport(report, t, 'en')
    expect(html).toContain('no-data')
  })

  it('renderHtmlReport tones and metrics', async () => {
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2()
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

  it('downloadHtmlReport triggers download', async () => {
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2()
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
    const report = await buildReportV2()
    const r = report.results[0] as { activeMs?: number; durationMs?: number }
    delete r.activeMs
    delete r.durationMs
    const t = (k: string) => k
    const html = renderHtmlReport(report, t, 'en')
    expect(html).toContain('<!doctype html>')
  })
})
