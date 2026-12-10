import { describe, expect, it } from 'vitest'
import {
  ACCURACY_TARGET_M,
  FIX_DEADLINE_MS,
  accuracyCircleRadius,
  canPassLocation,
  displayCoordinates,
  formatAccuracy,
  formatFirstFix,
  initialLocationState,
  LIVE_VIEW_MS,
  locationDetails,
  locationProgress,
  reduceLocation,
  roundCoordinate,
  searchingText,
  type Fix,
} from '../logic'

const fix = (over: Partial<Fix> = {}): Fix => ({
  latitude: 51.5074,
  longitude: -0.1278,
  accuracy: 12,
  altitude: null,
  speed: null,
  heading: null,
  timestamp: 0,
  ...over,
})

describe('location logic', () => {
  it('starts idle and never passes without a fix', () => {
    expect(initialLocationState.phase).toBe('idle')
    expect(canPassLocation(initialLocationState)).toBe(false)
  })

  it('requires a fix at or under 100 m inside the deadline', () => {
    const started = reduceLocation(initialLocationState, { type: 'start', now: 1_000 })
    const good = reduceLocation(started, { type: 'fix', fix: fix({ accuracy: 100 }), now: 2_000 })
    expect(good.phase).toBe('done')
    expect(canPassLocation(good)).toBe(true)

    const poor = reduceLocation(started, { type: 'fix', fix: fix({ accuracy: 101 }), now: 2_000 })
    expect(poor.phase).toBe('locating')
    expect(canPassLocation(poor)).toBe(false)
    expect(ACCURACY_TARGET_M).toBe(100)
  })

  it('keeps looking after a poor first fix, then passes when a good one arrives', () => {
    let s = reduceLocation(initialLocationState, { type: 'start', now: 0 })
    s = reduceLocation(s, { type: 'fix', fix: fix({ accuracy: 900 }), now: 1_000 })
    expect(s.highAccuracy).toBe(false)
    s = reduceLocation(s, { type: 'fix', fix: fix({ accuracy: 8 }), now: 5_000 })
    expect(s.highAccuracy).toBe(true)
    expect(s.phase).toBe('done')
    expect(s.firstFixMs).toBe(1_000)
  })

  it('times out a fix that only arrives after the deadline', () => {
    let s = reduceLocation(initialLocationState, { type: 'start', now: 0 })
    s = reduceLocation(s, { type: 'fix', fix: fix({ accuracy: 5 }), now: FIX_DEADLINE_MS + 1 })
    expect(s.phase).toBe('timeout')
    expect(canPassLocation(s)).toBe(false)
  })

  it('treats an explicit timeout event as a timeout', () => {
    const s = reduceLocation(reduceLocation(initialLocationState, { type: 'start', now: 0 }), {
      type: 'timeout',
    })
    expect(s.phase).toBe('timeout')
    expect(canPassLocation(s)).toBe(false)
  })

  it('reports denied and unavailable states without losing the phase', () => {
    const denied = reduceLocation(initialLocationState, { type: 'denied' })
    expect(denied.phase).toBe('denied')
    const unavailable = reduceLocation(initialLocationState, { type: 'unavailable' })
    expect(unavailable.phase).toBe('unavailable')
    expect(canPassLocation(denied)).toBe(false)
  })

  it('goes unsupported and ignores later events', () => {
    const u = reduceLocation(initialLocationState, { type: 'unsupported' })
    expect(u.phase).toBe('unsupported')
    expect(reduceLocation(u, { type: 'start', now: 0 })).toBe(u)
  })

  it('resets to idle', () => {
    const done = reduceLocation(reduceLocation(initialLocationState, { type: 'start', now: 0 }), {
      type: 'fix',
      fix: fix(),
      now: 1_000,
    })
    expect(reduceLocation(done, { type: 'reset' })).toEqual(initialLocationState)
  })

  it('rounds coordinates for display only', () => {
    expect(roundCoordinate(51.5074123)).toBe(51.507)
    expect(roundCoordinate(-0.1278123)).toBe(-0.128)
    expect(roundCoordinate(Number.NaN)).toBe(0)
    expect(displayCoordinates(null)).toBeNull()
    expect(displayCoordinates(fix())).toEqual({ lat: 51.507, lon: -0.128 })
  })

  it('formats accuracy and time to first fix in the active locale', () => {
    expect(formatAccuracy(12.4, 'en')).toBe('12 m')
    expect(formatFirstFix(null, 'en')).toBe('—')
    expect(formatFirstFix(1_234, 'en')).toBe('1.2 s')
    expect(formatFirstFix(12_000, 'en')).toBe('12 s')
    // Spanish uses a comma decimal separator, so "1,2 s" proves the locale
    // actually reaches the formatter instead of always formatting as English.
    expect(formatFirstFix(1_234, 'es')).toBe('1,2 s')
  })

  it('reports 0..1 progress across the deadline', () => {
    expect(locationProgress(initialLocationState, 0)).toBe(0)
    const started = reduceLocation(initialLocationState, { type: 'start', now: 1_000 })
    expect(locationProgress(started, 1_000 + FIX_DEADLINE_MS / 2)).toBe(0.5)
    expect(locationProgress(started, 1_000 + FIX_DEADLINE_MS * 5)).toBe(1)
    const done = reduceLocation(started, { type: 'fix', fix: fix(), now: 2_000 })
    expect(locationProgress(done, 99_000)).toBe(1)
  })

  it('clamps the accuracy circle radius', () => {
    expect(accuracyCircleRadius(null)).toBe(120)
    expect(accuracyCircleRadius(40)).toBe(10)
    expect(accuracyCircleRadius(99_999)).toBe(120)
    expect(accuracyCircleRadius(1)).toBe(6)
  })

  it('accepts fixes after the pass for the live view, and keeps the pass', () => {
    let s = reduceLocation(initialLocationState, { type: 'start', now: 0 })
    s = reduceLocation(s, { type: 'fix', fix: fix({ accuracy: 9 }), now: 1_000 })
    expect(s.phase).toBe('done')
    // A better fix during the 20 s live view updates the readout, not the verdict.
    s = reduceLocation(s, { type: 'fix', fix: fix({ accuracy: 4, speed: 2 }), now: 3_000 })
    expect(s.phase).toBe('done')
    expect(s.fix?.accuracy).toBe(4)
    expect(canPassLocation(s)).toBe(true)
    expect(LIVE_VIEW_MS).toBe(20_000)
  })

  it('describes the wait as elapsed of the deadline, in both locales', () => {
    expect(searchingText(0, 'en')).toBe('0s / 60s')
    expect(searchingText(30_000, 'en')).toBe('30s / 60s')
    expect(searchingText(61_000, 'en')).toBe('61s / 60s')
    // es is its own wording, not the English string.
    expect(searchingText(30_000, 'es')).not.toBe(searchingText(30_000, 'en'))
    expect(searchingText(30_000, 'es')).toContain('30')
  })

  it('records accuracy, first fix and high accuracy only — never coordinates', () => {
    const s = reduceLocation(reduceLocation(initialLocationState, { type: 'start', now: 0 }), {
      type: 'fix',
      fix: fix({ accuracy: 12.6, altitude: 30, heading: 90, speed: 4 }),
      now: 1_500,
    })
    const d = locationDetails(s)
    expect(d).toEqual({
      supported: true,
      accuracyMetres: 13,
      firstFixMs: 1500,
      highAccuracy: true,
    })
    const serialised = JSON.stringify(d)
    expect(serialised).not.toMatch(/lat|lon|51\.5|-0\.12|altitude|heading|speed/i)
  })
})
