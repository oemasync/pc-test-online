import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveToHistory, listHistory, removeFromHistory, clearHistory, compareWithPrevious } from '@/core/history'
import { buildReportV2 } from '@/core/report'
import { start, pass, setMetrics, reset as resetResults } from '@/core/results'

describe('history', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    resetResults()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('save and list', async () => {
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2()
    const entry = saveToHistory(report)
    expect(entry.id).toBeTruthy()
    const list = listHistory()
    expect(list).toHaveLength(1)
    expect(list[0]!.id).toBe(entry.id)
  })

  it('at most 10 entries newest first', async () => {
    for (let i = 0; i < 12; i++) {
      start('keyboard')
      pass('keyboard')
      await saveToHistory(await buildReportV2())
    }
    expect(listHistory().length).toBe(10)
  })

  it('remove and clear', async () => {
    start('keyboard')
    pass('keyboard')
    const entry = saveToHistory(await buildReportV2())
    removeFromHistory(entry.id)
    expect(listHistory()).toHaveLength(0)
    start('keyboard')
    pass('keyboard')
    saveToHistory(await buildReportV2())
    clearHistory()
    expect(listHistory()).toHaveLength(0)
  })

  it('fallback id when randomUUID missing', async () => {
    const orig = crypto.randomUUID
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
    start('keyboard')
    pass('keyboard')
    const entry = saveToHistory(await buildReportV2())
    expect(entry.id).toBeTruthy()
    Object.defineProperty(crypto, 'randomUUID', { value: orig, configurable: true })
  })

  it('survives unavailable storage', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('no') },
      setItem: () => { throw new Error('no') },
      removeItem: () => { throw new Error('no') },
    })
    expect(listHistory()).toEqual([])
    expect(() => clearHistory()).not.toThrow()
  })

  it('listHistory returns [] when localStorage undefined', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(listHistory()).toEqual([])
    vi.unstubAllGlobals()
  })

  it('ignores corrupt entries', () => {
    localStorage.setItem('pc-test-online:history', JSON.stringify([{ bad: true }, 'x']))
    expect(listHistory()).toEqual([])
  })

  it('compareWithPrevious lists changed numeric metrics', async () => {
    start('keyboard')
    setMetrics('keyboard', [{ key: 'm', labelKey: 'tests.keyboard.metrics.m', value: 1 }])
    pass('keyboard')
    saveToHistory(await buildReportV2())

    start('keyboard')
    setMetrics('keyboard', [{ key: 'm', labelKey: 'tests.keyboard.metrics.m', value: 2 }])
    pass('keyboard')
    const current = await buildReportV2()
    const changes = compareWithPrevious(current)
    expect(changes).toHaveLength(1)
    expect(changes[0]!.previous).toBe(1)
    expect(changes[0]!.current).toBe(2)
  })
})
