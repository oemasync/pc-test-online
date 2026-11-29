import { describe, expect, it, vi } from 'vitest'
import { buildReport, exportJson, buildReportV2 } from '@/core/report'
import { pass, reset, start } from '@/core/results'

describe('report', () => {
  it('buildReportV2 env failure', async () => {
    const w = {} as Record<string, unknown>
    Object.defineProperty(w, 'isSecureContext', { get() { throw new Error('boom') } })
    vi.stubGlobal('window', w)
    const report = await buildReportV2()
    expect(report.environment).toBeNull()
    vi.unstubAllGlobals()
  })

  it('builds a report', () => {
    reset()
    start('keyboard')
    pass('keyboard', { keys: 2 })
    const report = buildReport()
    expect(report.appVersion).toBeTruthy()
    expect(report.timestamp).toMatch(/^\d{4}-/)
    expect(typeof report.userAgent).toBe('string')
    expect(report.results).toHaveLength(1)
    expect(report.results[0]!.id).toBe('keyboard')
  })

  it('exportJson default filename', async () => {
    reset()
    start('keyboard')
    pass('keyboard')
    await exportJson()
  })

  it('exportJson with filename', async () => {
    reset()
    start('keyboard')
    pass('keyboard')
    await exportJson('custom.json')
  })

  it('exportJson triggers a download', async () => {
    reset()
    start('keyboard')
    pass('keyboard')
    const click = vi.fn()
    const anchor = { href: '', download: '', click } as unknown as HTMLAnchorElement
    const createSpy = vi.spyOn(document, 'createElement').mockReturnValue(anchor)
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => anchor)
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => anchor)
    await exportJson('out.json')
    expect(createSpy).toHaveBeenCalledWith('a')
    expect(anchor.download).toContain('.json')
    expect(click).toHaveBeenCalled()
    createSpy.mockRestore()
  })
})
