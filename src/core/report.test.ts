import { describe, expect, it, vi } from 'vitest'
import { exportJson, buildReportV2 } from '@/core/report'
import { pass, reset, start } from '@/core/results'
import { getTestModules } from '@/core/registry'

describe('report', () => {
  it('buildReportV2 env failure', async () => {
    const w = {} as Record<string, unknown>
    Object.defineProperty(w, 'isSecureContext', {
      get() {
        throw new Error('boom')
      },
    })
    vi.stubGlobal('window', w)
    const report = await buildReportV2('desktop')
    expect(report.environment).toBeNull()
    vi.unstubAllGlobals()
  })

  it('exportJson default filename', async () => {
    reset()
    start('keyboard')
    pass('keyboard')
    await exportJson(await buildReportV2('desktop'))
  })

  it('exportJson with filename', async () => {
    reset()
    start('keyboard')
    pass('keyboard')
    await exportJson(await buildReportV2('desktop'), 'custom.json')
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
    await exportJson(await buildReportV2('desktop'), 'out.json')
    expect(createSpy).toHaveBeenCalledWith('a')
    expect(anchor.download).toContain('.json')
    expect(click).toHaveBeenCalled()
    createSpy.mockRestore()
  })
})

describe('report per profile', () => {
  // Audit M1 r1 #8: the report is per profile — totals, score and the profile it
  // names. Desktop must keep main's numbers (extras reported, never scored).
  it('buildReportV2(profile) is the profile it is given', async () => {
    reset()
    start('keyboard')
    pass('keyboard')
    const desktop = await buildReportV2('desktop')
    expect(desktop.profile).toBe('desktop')

    const phone = await buildReportV2('phone')
    expect(phone.profile).toBe('phone')
    // the report carries every flow module for the profile, pending included
    expect(phone.results.map((r) => r.id)).toEqual([
      'display',
      'touch',
      'camera-front',
      'camera-back',
      'flashlight',
      'microphone',
      'speakers',
      'sensors',
      'vibration',
      'location',
      'nfc',
      'battery',
    ])
    // the phone flow is its own denominator: 12 flow modules (webcam is
    // desktop-only; camera-front/back/flashlight take its place, merged with
    // main's vibration/location/nfc).
    expect(phone.score.total).toBe(12)
    expect(phone.score.total).toBe(
      getTestModules('phone').filter((m) => m.profiles.phone === 'flow').length,
    )

    const tablet = await buildReportV2('tablet')
    expect(tablet.profile).toBe('tablet')
    expect(tablet.score.total).toBe(
      getTestModules('tablet').filter((m) => m.profiles.tablet === 'flow').length,
    )
  })

  // Audit M1 r1 #2: exportJson must serialise the report it is handed, not a
  // freshly built desktop one.
  it('exportJson writes the report it is given', async () => {
    reset()
    start('display')
    pass('display')
    const report = await buildReportV2('phone')
    let blobText = ''
    const anchor = { href: '', download: '', click: vi.fn() } as unknown as HTMLAnchorElement
    const createSpy = vi.spyOn(document, 'createElement').mockReturnValue(anchor)
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => anchor)
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => anchor)
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
      void (b as Blob).text().then((t) => (blobText = t))
      return 'blob:x'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {
      /* noop */
    })
    await exportJson(report, 'x.json')
    await Promise.resolve()
    expect(JSON.parse(blobText).profile).toBe('phone')
    expect(anchor.download).toBe('x.json')
    createSpy.mockRestore()
    vi.restoreAllMocks()
  })
})
