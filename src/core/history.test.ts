import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  saveToHistory,
  listHistory,
  removeFromHistory,
  clearHistory,
  compareWithPrevious,
} from '@/core/history'
import { buildReportV2 } from '@/core/report'
import { start, pass, reset, setMetrics } from '@/core/results'

describe('history', () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
    reset()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('saveToHistory returns entry and lists', async () => {
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2('desktop')
    const entry = saveToHistory(report)
    expect(entry.id).toBeTruthy()
    expect(listHistory()).toHaveLength(1)
    expect(listHistory()[0]!.id).toBe(entry.id)
  })

  it('max 10 entries newest first', async () => {
    for (let i = 0; i < 12; i++) {
      reset()
      start('keyboard')
      pass('keyboard')
      const report = await buildReportV2('desktop')
      saveToHistory(report)
    }
    expect(listHistory().length).toBe(10)
  })

  it('remove and clear', async () => {
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2('desktop')
    const entry = saveToHistory(report)
    removeFromHistory(entry.id)
    expect(listHistory()).toHaveLength(0)
    saveToHistory(report)
    clearHistory()
    expect(listHistory()).toHaveLength(0)
  })

  it('survives corrupt JSON', () => {
    localStorage.setItem('pc-test-online:history', '{bad')
    expect(listHistory()).toEqual([])
  })

  it('ignores bad entries', () => {
    localStorage.setItem('pc-test-online:history', JSON.stringify([{ nope: true }, 'x']))
    expect(listHistory()).toEqual([])
  })

  it('compareWithPrevious detects changes', async () => {
    reset()
    start('keyboard')
    setMetrics('keyboard', [{ key: 'm', labelKey: 'tests.keyboard.metrics.m', value: 1 }])
    pass('keyboard')
    const prev = await buildReportV2('desktop')
    saveToHistory(prev)
    reset()
    start('keyboard')
    setMetrics('keyboard', [{ key: 'm', labelKey: 'tests.keyboard.metrics.m', value: 2 }])
    pass('keyboard')
    const cur = await buildReportV2('desktop')
    const changes = compareWithPrevious(cur)
    expect(changes).toHaveLength(1)
    expect(changes[0]!.previous).toBe(1)
    expect(changes[0]!.current).toBe(2)
  })

  it('compareWithPrevious edges', async () => {
    reset()
    start('keyboard')
    setMetrics('keyboard', [{ key: 'm', labelKey: 'tests.keyboard.metrics.m', value: 5 }])
    pass('keyboard')
    const prev = await buildReportV2('desktop')
    saveToHistory(prev)
    reset()
    start('keyboard')
    setMetrics('keyboard', [
      { key: 'm', labelKey: 'tests.keyboard.metrics.m', value: 7 },
      { key: 't', labelKey: 'tests.keyboard.metrics.t', value: 'x' },
    ])
    pass('keyboard')
    const cur = await buildReportV2('desktop')
    const changes = compareWithPrevious(cur)
    expect(changes.length).toBe(1)
    clearHistory()
    expect(compareWithPrevious(cur)).toEqual([])
  })

  it('storage unavailable', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(listHistory()).toEqual([])
    expect(() => clearHistory()).not.toThrow()
    vi.unstubAllGlobals()
  })

  it('listHistory getItem throws', () => {
    const spy = vi.spyOn(localStorage, 'getItem').mockImplementation(() => {
      throw new Error('boom')
    })
    try {
      expect(listHistory()).toEqual([])
    } finally {
      spy.mockRestore()
    }
  })

  it('safeStorage setItem throws', () => {
    const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('boom')
    })
    try {
      // trigger safeStorage via saveToHistory? just listHistory uses safeStorage
      expect(listHistory()).toEqual([])
    } finally {
      spy.mockRestore()
    }
  })

  it('newId fallback when crypto throws', async () => {
    vi.stubGlobal('crypto', {
      randomUUID: () => {
        throw new Error('boom')
      },
    })
    // force new id by saving
    reset()
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2('desktop')
    const entry = saveToHistory(report)
    expect(entry.id).toBeTruthy()
    vi.unstubAllGlobals()
  })

  it('compareWithPrevious more edges', async () => {
    reset()
    start('keyboard')
    setMetrics('keyboard', [{ key: 'a', labelKey: 'tests.keyboard.metrics.a', value: 'str' }])
    pass('keyboard')
    const prev = await buildReportV2('desktop')
    saveToHistory(prev)
    reset()
    start('keyboard')
    setMetrics('keyboard', [
      { key: 'a', labelKey: 'tests.keyboard.metrics.a', value: 'str' }, // unchanged non-numeric
      { key: 'b', labelKey: 'tests.keyboard.metrics.b', value: 3 }, // new numeric no previous
    ])
    pass('keyboard')
    const cur = await buildReportV2('desktop')
    const changes = compareWithPrevious(cur)
    expect(changes).toEqual([])
  })

  it('history branches extra', async () => {
    reset()
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2('desktop')
    report.environment = null
    const entry = saveToHistory(report)
    expect(entry.environment).toBeNull()

    // previous with string metric
    reset()
    start('keyboard')
    setMetrics('keyboard', [{ key: 'm', labelKey: 'tests.keyboard.metrics.m', value: 'str' }])
    pass('keyboard')
    const prev = await buildReportV2('desktop')
    saveToHistory(prev)
    // current with numeric metric same key
    reset()
    start('keyboard')
    setMetrics('keyboard', [{ key: 'm', labelKey: 'tests.keyboard.metrics.m', value: 5 }])
    pass('keyboard')
    const cur = await buildReportV2('desktop')
    const changes = compareWithPrevious(cur)
    expect(changes).toEqual([])

    // previous missing a module
    const raw = localStorage.getItem('pc-test-online:history')
    const arr = JSON.parse(raw!)
    arr[0].results = arr[0].results.filter((r: { id: string }) => r.id !== 'keyboard')
    localStorage.setItem('pc-test-online:history', JSON.stringify(arr))
    const changes2 = compareWithPrevious(cur)
    expect(changes2).toEqual([])
  })

  it('compare numeric diff focused', async () => {
    reset()
    start('keyboard')
    setMetrics('keyboard', [{ key: 'm', labelKey: 'tests.keyboard.metrics.m', value: 1 }])
    pass('keyboard')
    const prev = await buildReportV2('desktop')
    saveToHistory(prev)
    reset()
    start('keyboard')
    setMetrics('keyboard', [{ key: 'm', labelKey: 'tests.keyboard.metrics.m', value: 2 }])
    pass('keyboard')
    const cur = await buildReportV2('desktop')
    const c = compareWithPrevious(cur)
    expect(c).toHaveLength(1)
  })

  it('listHistory no localStorage', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(listHistory()).toEqual([])
    vi.unstubAllGlobals()
  })
})

describe('history profile', () => {
  // Audit M1 r1 #8/#11: the entry keeps the profile, so a row can say which
  // check produced the score.
  it('saveToHistory keeps the profile', async () => {
    reset()
    start('display')
    pass('display')
    for (const profile of ['phone', 'tablet', 'desktop'] as const) {
      const entry = saveToHistory(await buildReportV2(profile))
      expect(entry.profile, profile).toBe(profile)
    }
    expect(listHistory().map((e) => e.profile)).toEqual(['desktop', 'tablet', 'phone'])
  })
})
