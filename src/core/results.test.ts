import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import {
  activeTime,
  attachVisibilityTracking,
  concludedCount,
  elapsed,
  enter,
  fail,
  getAllResults,
  getResult,
  getStatus,
  isLive,
  leave,
  leaveAll,
  markStarted,
  pass,
  progress,
  reset,
  resume,
  setLive,
  setMetrics,
  skip,
  start,
  suggest,
  upsertMetric,
  useResults,
} from '@/core/results'

describe('results store', () => {
  beforeEach(() => {
    sessionStorage.clear()
    reset()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('starts and tracks running status', () => {
    start('keyboard')
    expect(getStatus('keyboard')).toBe('running')
    expect(getResult('keyboard')?.startedAt).toBeDefined()
  })

  it('passes with details and duration', () => {
    vi.setSystemTime(1000)
    start('keyboard')
    vi.setSystemTime(1500)
    pass('keyboard', { keys: 5 })
    const r = getResult('keyboard')
    expect(r?.status).toBe('passed')
    expect(r?.details).toEqual({ keys: 5 })
    expect(r?.durationMs).toBe(500)
    expect(elapsed('keyboard')).toBe(500)
  })

  it('fails with note', () => {
    start('keyboard')
    fail('keyboard', undefined, 'boom')
    expect(getResult('keyboard')?.status).toBe('failed')
    expect(getResult('keyboard')?.note).toBe('boom')
  })

  it('skips', () => {
    skip('keyboard')
    expect(getStatus('keyboard')).toBe('skipped')
  })

  it('elapsed uses fake timers while running', () => {
    vi.setSystemTime(2000)
    start('keyboard')
    vi.setSystemTime(2300)
    expect(elapsed('keyboard')).toBe(300)
  })

  it('reset clears all', () => {
    start('keyboard')
    reset()
    expect(getStatus('keyboard')).toBe('pending')
    expect(Object.keys(getAllResults())).toHaveLength(0)
  })

  it('persists to sessionStorage', () => {
    start('keyboard')
    pass('keyboard')
    const raw = sessionStorage.getItem('pc-test-online:results')
    expect(raw).toContain('keyboard')
  })

  it('reactivity: computed status updates for a new id', () => {
    const statusRef = computed(() => getStatus('never-seen'))
    expect(statusRef.value).toBe('pending')
    start('never-seen')
    expect(statusRef.value).toBe('running')
    pass('never-seen')
    expect(statusRef.value).toBe('passed')
  })

  it('handles sessionStorage failures gracefully', () => {
    const setItem = vi.spyOn(sessionStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    expect(() => start('x')).not.toThrow()
    setItem.mockRestore()

    const removeItem = vi.spyOn(sessionStorage, 'removeItem').mockImplementation(() => {
      throw new Error('fail')
    })
    expect(() => reset()).not.toThrow()
    removeItem.mockRestore()
  })

  it('loads valid persisted data', async () => {
    sessionStorage.clear()
    reset()
    const data = { keyboard: { id: 'keyboard', status: 'passed', durationMs: 5, details: {} } }
    sessionStorage.setItem('pc-test-online:results', JSON.stringify(data))
    vi.resetModules()
    const mod = await import('@/core/results')
    expect(mod.getStatus('keyboard')).toBe('passed')
  })

  it('drops invalid persisted data on load', async () => {
    sessionStorage.clear()
    reset()
    sessionStorage.setItem(
      'pc-test-online:results',
      JSON.stringify({ bad: { id: 'bad', status: 'passed' } }),
    )
    vi.resetModules()
    const mod = await import('@/core/results')
    expect(mod.getStatus('bad')).toBe('pending')
  })

  it('loads empty on null or array persisted data', async () => {
    sessionStorage.clear()
    reset()
    sessionStorage.setItem('pc-test-online:results', JSON.stringify(null))
    vi.resetModules()
    let mod = await import('@/core/results')
    expect(mod.getAllResults()).toEqual({})

    sessionStorage.setItem('pc-test-online:results', JSON.stringify([1, 2]))
    vi.resetModules()
    mod = await import('@/core/results')
    expect(mod.getAllResults()).toEqual({})
  })

  it('isResult rejects non-string id', async () => {
    sessionStorage.clear()
    reset()
    sessionStorage.setItem(
      'pc-test-online:results',
      JSON.stringify({ a: { id: 1, status: 'passed', durationMs: 1, details: {} } }),
    )
    vi.resetModules()
    const mod = await import('@/core/results')
    expect(mod.getStatus('a')).toBe('pending')
  })

  it('isResult rejects non-number duration', async () => {
    sessionStorage.clear()
    reset()
    sessionStorage.setItem(
      'pc-test-online:results',
      JSON.stringify({ a: { id: 'a', status: 'passed', durationMs: 'x', details: {} } }),
    )
    vi.resetModules()
    const mod = await import('@/core/results')
    expect(mod.getStatus('a')).toBe('pending')
  })

  it('isResult rejects missing details', async () => {
    sessionStorage.clear()
    reset()
    sessionStorage.setItem(
      'pc-test-online:results',
      JSON.stringify({ a: { id: 'a', status: 'passed', durationMs: 1 } }),
    )
    vi.resetModules()
    const mod = await import('@/core/results')
    expect(mod.getStatus('a')).toBe('pending')
  })

  it('isResult rejects non-object details', async () => {
    sessionStorage.clear()
    reset()
    sessionStorage.setItem(
      'pc-test-online:results',
      JSON.stringify({ a: { id: 'a', status: 'passed', durationMs: 1, details: null } }),
    )
    vi.resetModules()
    const mod = await import('@/core/results')
    expect(mod.getStatus('a')).toBe('pending')
  })

  it('loadInitial catches sessionStorage errors', async () => {
    sessionStorage.clear()
    reset()
    const getItem = vi.spyOn(sessionStorage, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.resetModules()
    const mod = await import('@/core/results')
    expect(mod.getAllResults()).toEqual({})
    getItem.mockRestore()
  })

  it('elapsed returns 0 for unknown id', () => {
    expect(elapsed('nope')).toBe(0)
  })
})

describe('results new behaviour', () => {
  beforeEach(() => {
    sessionStorage.clear()
    reset()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('enter starts the clock but does not start the test (U3)', () => {
    vi.setSystemTime(1000)
    enter('a')
    // opening a page must not change its state
    expect(getStatus('a')).toBe('pending')
    expect(getResult('a')?.visits).toBe(1)
    // ... but the active-time clock does run
    vi.setSystemTime(1300)
    expect(activeTime('a')).toBe(300)
  })

  // Audit round 2 #1: resume() starts the clock without counting a visit, so a
  // module that becomes usable again after a capability change keeps visits = 1.
  it('resume starts the clock without counting a visit', () => {
    vi.setSystemTime(1000)
    enter('a')
    expect(getResult('a')?.visits).toBe(1)

    vi.setSystemTime(1500)
    leave('a')
    expect(getResult('a')?.activeMs).toBe(500)

    // usable -> unusable -> usable on the same id
    vi.setSystemTime(2000)
    resume('a')
    expect(getResult('a')?.visits).toBe(1)
    vi.setSystemTime(2300)
    // activeTime is accumulated + the current run: 500 frozen + 300 resumed.
    expect(activeTime('a')).toBe(800)

    // the resumed stretch is added to activeMs on the next leave
    vi.setSystemTime(2600)
    leave('a')
    expect(getResult('a')?.activeMs).toBe(1100)
    expect(getResult('a')?.visits).toBe(1)
  })

  it('resume creates the record when it does not exist yet', () => {
    vi.setSystemTime(1000)
    resume('b')
    expect(getResult('b')?.visits).toBeUndefined()
    vi.setSystemTime(1400)
    expect(activeTime('b')).toBe(400)
  })

  it('markStarted turns a pending test into running exactly once (U3)', () => {
    enter('a')
    expect(getStatus('a')).toBe('pending')
    markStarted('a')
    expect(getStatus('a')).toBe('running')
    const startedAt = getResult('a')?.startedAt
    vi.setSystemTime(5000)
    markStarted('a')
    expect(getStatus('a')).toBe('running')
    // a second interaction must not re-stamp the start time
    expect(getResult('a')?.startedAt).toBe(startedAt)
  })

  it('enter marks running only once the tester interacted (U3)', () => {
    vi.setSystemTime(1000)
    enter('a')
    markStarted('a')
    expect(getStatus('a')).toBe('running')
    expect(getResult('a')?.visits).toBe(1)
    pass('a')
    vi.setSystemTime(2000)
    enter('a')
    expect(getStatus('a')).toBe('passed')
    expect(getResult('a')?.visits).toBe(2)
  })

  it('setLive reports activity and drives isLive (U2)', () => {
    expect(isLive('a')).toBe(false)
    setLive('a', true)
    expect(isLive('a')).toBe(true)
    // module activity also counts as an interaction
    expect(getStatus('a')).toBe('running')
    setLive('a', false)
    expect(isLive('a')).toBe(false)
    expect(getStatus('a')).toBe('running')
  })

  it('reset clears the interaction and live sets', () => {
    enter('a')
    markStarted('a')
    setLive('a', true)
    reset()
    expect(isLive('a')).toBe(false)
    expect(getStatus('a')).toBe('pending')
    // after a reset the module must interact again to be "In progress"
    enter('b')
    expect(getStatus('b')).toBe('pending')
  })

  it('leave accumulates activeMs', () => {
    vi.setSystemTime(1000)
    enter('a')
    vi.setSystemTime(1300)
    leave('a')
    expect(getResult('a')?.activeMs).toBe(300)
    expect(activeTime('a')).toBe(300)
  })

  it('activeTime includes current active span', () => {
    vi.setSystemTime(1000)
    enter('a')
    vi.setSystemTime(1200)
    expect(activeTime('a')).toBe(200)
  })

  it('finish sets durationMs to activeTime', () => {
    vi.setSystemTime(1000)
    enter('a')
    vi.setSystemTime(1500)
    pass('a')
    expect(getResult('a')?.durationMs).toBe(500)
  })

  it('start resets and enters', () => {
    vi.setSystemTime(1000)
    start('a')
    expect(getStatus('a')).toBe('running')
    expect(getResult('a')?.visits).toBe(1)
  })

  it('setMetrics validates uniqueness in dev', () => {
    const metrics = [
      { key: 'x', labelKey: 'l', value: 1 },
      { key: 'x', labelKey: 'l2', value: 2 },
    ]
    // dev mode throws
    expect(() => setMetrics('a', metrics as never)).toThrow()
  })

  it('setMetrics stores metrics', () => {
    setMetrics('a', [{ key: 'x', labelKey: 'l', value: 1 }])
    expect(getResult('a')?.metrics).toHaveLength(1)
  })

  it('upsertMetric updates existing', () => {
    setMetrics('a', [{ key: 'x', labelKey: 'l', value: 1 }])
    upsertMetric('a', { key: 'x', labelKey: 'l', value: 2 })
    expect(getResult('a')?.metrics?.[0]?.value).toBe(2)
    upsertMetric('a', { key: 'y', labelKey: 'l2', value: 3 })
    expect(getResult('a')?.metrics).toHaveLength(2)
  })

  it('suggest stores and clears', () => {
    suggest('a', { verdict: 'pass', reasonKey: 'r' })
    expect(getResult('a')?.suggestion?.verdict).toBe('pass')
    suggest('a', null)
    expect(getResult('a')?.suggestion).toBeUndefined()
  })

  it('concludedCount and progress', () => {
    start('a')
    pass('a')
    skip('b')
    expect(concludedCount()).toBe(2)
    const p = progress(['a', 'b', 'c'])
    expect(p.done).toBe(2)
    expect(p.total).toBe(3)
    expect(p.ratio).toBeCloseTo(2 / 3)
  })

  it('pass accepts metrics opt', () => {
    start('a')
    pass('a', { k: 1 }, { metrics: [{ key: 'm', labelKey: 'l', value: 5 }] })
    expect(getResult('a')?.metrics?.[0]?.value).toBe(5)
  })

  it('useResults returns readonly computed', () => {
    const r = useResults()
    expect(r.value).toBeDefined()
  })

  it('leaveAll leaves active', () => {
    vi.setSystemTime(1000)
    enter('a')
    vi.setSystemTime(1200)
    leaveAll()
    expect(getResult('a')?.activeMs).toBe(200)
  })

  it('loads valid persisted data with new fields', async () => {
    sessionStorage.setItem(
      'pc-test-online:results',
      JSON.stringify({
        a: {
          id: 'a',
          status: 'passed',
          durationMs: 0,
          details: {},
          activeMs: 5,
          visits: 2,
          metrics: [
            { key: 'x', labelKey: 'l', value: 1, unit: 'ms', tone: 'success', hintKey: 'h' },
          ],
          suggestion: { verdict: 'pass', reasonKey: 'r', params: { n: 1 } },
        },
      }),
    )
    vi.resetModules()
    const mod = await import('@/core/results')
    expect(mod.getResult('a')?.metrics).toHaveLength(1)
    expect(mod.getResult('a')?.suggestion?.params?.n).toBe(1)
  })

  it('rejects malformed persisted data', async () => {
    sessionStorage.setItem(
      'pc-test-online:results',
      JSON.stringify({
        a: { id: 'a', status: 'passed', durationMs: 0, details: {}, metrics: 'bad' },
        b: { id: 'b', status: 'nope', durationMs: 0, details: {} },
        c: { id: 'c', status: 'passed', durationMs: 'x', details: {} },
        d: { id: 'd', status: 'passed', durationMs: 0, details: 5 },
        e: { id: 'e', status: 'passed', durationMs: 0, details: {}, activeMs: 'x' },
        f: { id: 'f', status: 'passed', durationMs: 0, details: {}, visits: 'x' },
        g: {
          id: 'g',
          status: 'passed',
          durationMs: 0,
          details: {},
          suggestion: { verdict: 'maybe', reasonKey: 'r' },
        },
        h: { id: 'h', status: 'passed', durationMs: 0, details: {}, metrics: [{ key: 'x' }] },
      }),
    )
    vi.resetModules()
    const mod = await import('@/core/results')
    expect(mod.getResult('a')).toBeUndefined()
    expect(mod.getResult('b')).toBeUndefined()
    expect(mod.getResult('c')).toBeUndefined()
    expect(mod.getResult('d')).toBeUndefined()
    expect(mod.getResult('e')).toBeUndefined()
    expect(mod.getResult('f')).toBeUndefined()
    expect(mod.getResult('g')).toBeUndefined()
    expect(mod.getResult('h')).toBeUndefined()
  })

  it('loadInitial handles non-object and corrupt json', async () => {
    sessionStorage.setItem('pc-test-online:results', 'not json')
    vi.resetModules()
    const mod1 = await import('@/core/results')
    expect(mod1.getAllResults()).toEqual({})

    sessionStorage.setItem('pc-test-online:results', JSON.stringify([1, 2]))
    vi.resetModules()
    const mod2 = await import('@/core/results')
    expect(mod2.getAllResults()).toEqual({})

    sessionStorage.setItem(
      'pc-test-online:results',
      JSON.stringify({ a: { id: 'a', status: 'passed', durationMs: 0, details: {}, note: 5 } }),
    )
    vi.resetModules()
    const mod3 = await import('@/core/results')
    expect(mod3.getResult('a')).toBeUndefined()
  })

  it('loadInitial validates suggestion params and metric fields', async () => {
    sessionStorage.setItem(
      'pc-test-online:results',
      JSON.stringify({
        a: {
          id: 'a',
          status: 'passed',
          durationMs: 0,
          details: {},
          suggestion: { verdict: 'pass', reasonKey: 'r', params: { n: true } },
        },
        b: {
          id: 'b',
          status: 'passed',
          durationMs: 0,
          details: {},
          metrics: [{ key: 'x', labelKey: 'l', value: 1, unit: 5 }],
        },
        c: {
          id: 'c',
          status: 'passed',
          durationMs: 0,
          details: {},
          metrics: [{ key: 'x', labelKey: 'l', value: 1, tone: 'nope' }],
        },
        d: {
          id: 'd',
          status: 'passed',
          durationMs: 0,
          details: {},
          metrics: [{ key: 'x', labelKey: 'l', value: 1, hintKey: 5 }],
        },
        e: {
          id: 'e',
          status: 'passed',
          durationMs: 0,
          details: {},
          metrics: [{ key: 'x', labelKey: 5, value: 1 }],
        },
        f: {
          id: 'f',
          status: 'passed',
          durationMs: 0,
          details: {},
          metrics: [{ key: 5, labelKey: 'l', value: 1 }],
        },
        g: {
          id: 'g',
          status: 'passed',
          durationMs: 0,
          details: {},
          metrics: [{ key: 'x', labelKey: 'l', value: undefined }],
        },
        h: {
          id: 'h',
          status: 'passed',
          durationMs: 0,
          details: {},
          suggestion: { verdict: 'pass', reasonKey: 5 },
        },
        i: { id: 'i', status: 'passed', durationMs: 0, details: {}, suggestion: 'x' },
      }),
    )
    vi.resetModules()
    const mod = await import('@/core/results')
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']) {
      expect(mod.getResult(id)).toBeUndefined()
    }
  })

  it('leave inactive and attach non-browser', () => {
    // leave inactive
    enter('z')
    leave('z')
    leave('z') // since undefined
    // attach in non-browser
    vi.stubGlobal('document', undefined)
    const cleanup = attachVisibilityTracking()
    expect(typeof cleanup).toBe('function')
    cleanup()
    vi.unstubAllGlobals()
  })

  it('setMetrics prod dedupe', () => {
    // force prod mode
    const env = import.meta.env as { DEV: boolean }
    const prev = env.DEV
    env.DEV = false
    setMetrics('p', [
      { key: 'x', labelKey: 'l', value: 1 },
      { key: 'x', labelKey: 'l2', value: 2 },
    ])
    expect(getResult('p')?.metrics).toHaveLength(1)
    env.DEV = prev
  })

  it('persisted invalid value types', async () => {
    sessionStorage.setItem(
      'pc-test-online:results',
      JSON.stringify({
        a: {
          id: 'a',
          status: 'passed',
          durationMs: 0,
          details: {},
          metrics: [{ key: 'x', labelKey: 'l', value: { bad: 1 } }],
        },
        b: {
          id: 'b',
          status: 'passed',
          durationMs: 0,
          details: {},
          metrics: [{ key: 'x', labelKey: 'l', value: 1, tone: 'nope' }],
        },
        c: { id: 'c', status: 'passed', durationMs: 0, details: {}, startedAt: 'x' },
        d: { id: 'd', status: 'passed', durationMs: 0, details: {}, finishedAt: 'x' },
        e: {
          id: 'e',
          status: 'passed',
          durationMs: 0,
          details: {},
          suggestion: { verdict: 'pass', reasonKey: 'r' },
        },
      }),
    )
    vi.resetModules()
    const mod = await import('@/core/results')
    expect(mod.getResult('a')).toBeUndefined()
    expect(mod.getResult('b')).toBeUndefined()
    expect(mod.getResult('c')).toBeUndefined()
    expect(mod.getResult('d')).toBeUndefined()
    // e valid (no params) should load
    expect(mod.getResult('e')?.suggestion).toBeDefined()
  })

  it('persisted invalid details value', async () => {
    sessionStorage.setItem(
      'pc-test-online:results',
      JSON.stringify({
        a: { id: 'a', status: 'passed', durationMs: 0, details: { x: { bad: 1 } } },
      }),
    )
    vi.resetModules()
    const mod = await import('@/core/results')
    expect(mod.getResult('a')).toBeUndefined()
  })

  it('visibilitychange re-enter', () => {
    enter('z')
    const cleanup = attachVisibilityTracking()
    // simulate hidden then visible
    Object.defineProperty(document, 'hidden', { value: true, writable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'hidden', { value: false, writable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    cleanup()
  })

  it('enter while active accrues prior elapsed', () => {
    vi.setSystemTime(1000)
    enter('a')
    vi.setSystemTime(1500)
    enter('a')
    expect(getResult('a')?.activeMs).toBe(500)
    expect(getResult('a')?.visits).toBe(2)
  })

  it('leave clears currentId', () => {
    vi.setSystemTime(1000)
    enter('z')
    vi.setSystemTime(1100)
    leave('z')
    const visitsBefore = getResult('z')?.visits
    const cleanup = attachVisibilityTracking()
    Object.defineProperty(document, 'hidden', { value: true, writable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'hidden', { value: false, writable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    cleanup()
    expect(getResult('z')?.visits).toBe(visitsBefore)
  })

  it('visibility round trip does not change visits', () => {
    vi.setSystemTime(1000)
    enter('z')
    const visitsBefore = getResult('z')?.visits
    const cleanup = attachVisibilityTracking()
    Object.defineProperty(document, 'hidden', { value: true, writable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'hidden', { value: false, writable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    cleanup()
    expect(getResult('z')?.visits).toBe(visitsBefore)
  })

  it('hidden time is not counted', () => {
    vi.setSystemTime(1000)
    enter('z')
    const cleanup = attachVisibilityTracking()
    Object.defineProperty(document, 'hidden', { value: true, writable: true })
    vi.setSystemTime(1200)
    document.dispatchEvent(new Event('visibilitychange'))
    vi.setSystemTime(1500)
    Object.defineProperty(document, 'hidden', { value: false, writable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    vi.setSystemTime(1600)
    leave('z')
    cleanup()
    expect(getResult('z')?.activeMs).toBe(300)
  })

  it('attachVisibilityTracking installs and cleans up', () => {
    const cleanup = attachVisibilityTracking()
    expect(typeof cleanup).toBe('function')
    cleanup()
  })
})
