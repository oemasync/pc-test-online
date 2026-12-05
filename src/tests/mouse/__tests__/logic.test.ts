import { describe, expect, it } from 'vitest'
import {
  beginDrag,
  CHATTER_THRESHOLD_MS,
  computeMouseMetrics,
  createClickTimeline,
  createDragState,
  deltaModeLabel,
  DOUBLE_CLICK_MAX_MS,
  endDrag,
  formatNumber,
  median,
  moveDrag,
  nearestStandardRate,
  normalizeDeltaMode,
  pushClick,
  pushSample,
  STANDARD_RATES,
  wheelDirection,
} from '../logic'

describe('wheel classification', () => {
  it('classifies the four directions', () => {
    expect(wheelDirection(0, -100)).toBe('up')
    expect(wheelDirection(0, 100)).toBe('down')
    expect(wheelDirection(-100, 0)).toBe('left')
    expect(wheelDirection(100, 0)).toBe('right')
  })

  it('returns null for a zero delta', () => {
    expect(wheelDirection(0, 0)).toBeNull()
  })

  it('prefers the dominant axis', () => {
    expect(wheelDirection(10, -100)).toBe('up')
    expect(wheelDirection(-100, 10)).toBe('left')
  })

  it('normalizes deltaMode and labels it', () => {
    expect(normalizeDeltaMode(0)).toBe(0)
    expect(normalizeDeltaMode(1)).toBe(1)
    expect(normalizeDeltaMode(2)).toBe(2)
    expect(normalizeDeltaMode(7)).toBe(0)
    expect(deltaModeLabel(0)).toBe('pixels')
    expect(deltaModeLabel(1)).toBe('lines')
    expect(deltaModeLabel(2)).toBe('pages')
  })
})

describe('polling estimate', () => {
  it('derives Hz from the median interval', () => {
    let w = pushSample([], 0)
    for (let t = 1; t <= 10; t += 1) w = pushSample(w.samples, t * 4) // 4 ms apart
    expect(w.medianHz).toBeCloseTo(250, 0)
    expect(w.nearestRate).toBe(250)
  })

  it('caps the nearest rate at 4000', () => {
    expect(nearestStandardRate(8000)).toBe(4000)
    expect(nearestStandardRate(4000)).toBe(4000)
  })

  it('ignores long idle gaps', () => {
    let w = pushSample([], 0)
    w = pushSample(w.samples, 4)
    w = pushSample(w.samples, 8)
    w = pushSample(w.samples, 5000) // big gap
    // only the 4-8 interval survives; the 4992 ms gap is dropped
    expect(w.intervals).toEqual([4, 4])
  })

  it('drops samples outside the window', () => {
    let w = pushSample([], 0)
    w = pushSample(w.samples, 10)
    w = pushSample(w.samples, 20000)
    expect(w.samples).toEqual([20000])
  })

  it('median handles even and odd lists', () => {
    expect(median([])).toBeNull()
    expect(median([3])).toBe(3)
    expect(median([1, 3])).toBe(2)
    expect(median([5, 1, 3])).toBe(3)
  })

  it('every standard rate is reachable', () => {
    for (const r of STANDARD_RATES) expect(nearestStandardRate(r)).toBe(r)
  })
})

describe('click timeline and chatter', () => {
  it('records intervals between clicks', () => {
    let tl = createClickTimeline()
    tl = pushClick(tl, 0, 1000)
    tl = pushClick(tl, 0, 1120)
    expect(tl.intervals).toEqual([120])
    expect(tl.last).toBe(120)
    expect(tl.min).toBe(120)
  })

  it('flags sub-threshold intervals as chatter', () => {
    let tl = createClickTimeline()
    tl = pushClick(tl, 0, 1000)
    tl = pushClick(tl, 0, 1010)
    expect(tl.chatter.length).toBe(1)
    expect(tl.chatter[0]!.intervalMs).toBe(10)
  })

  // A left click followed 20 ms later by a right click is two different
  // buttons, not switch bounce: chatter is measured per button.
  it('does not count a left click and a right click 20 ms apart as chatter', () => {
    let tl = createClickTimeline()
    tl = pushClick(tl, 0, 1000)
    tl = pushClick(tl, 2, 1020)
    expect(tl.chatter).toEqual([])
    expect(tl.intervals).toEqual([])
    expect(tl.last).toBeNull()
  })

  it('still flags two clicks on the same button 20 ms apart', () => {
    let tl = createClickTimeline()
    tl = pushClick(tl, 0, 1000)
    tl = pushClick(tl, 0, 1020)
    expect(tl.chatter.length).toBe(1)
    expect(tl.chatter[0]!.button).toBe(0)
    expect(tl.chatter[0]!.intervalMs).toBe(20)
  })

  it('measures the interval against the same button, not the last click', () => {
    let tl = createClickTimeline()
    tl = pushClick(tl, 0, 1000)
    tl = pushClick(tl, 2, 1010)
    tl = pushClick(tl, 0, 1100)
    // 100 ms since the previous LEFT click, even though a right click landed
    // 90 ms earlier.
    expect(tl.intervals).toEqual([100])
    expect(tl.last).toBe(100)
    expect(tl.chatter).toEqual([])
  })

  it('the threshold is 30 ms', () => {
    expect(CHATTER_THRESHOLD_MS).toBe(30)
    expect(DOUBLE_CLICK_MAX_MS).toBe(500)
  })

  it('caps the stored intervals', () => {
    let tl = createClickTimeline()
    for (let i = 0; i < 80; i += 1) tl = pushClick(tl, 0, 1000 + i * 100)
    expect(tl.intervals.length).toBeLessThanOrEqual(50)
  })
})

describe('drag', () => {
  it('begins, moves and completes past the threshold', () => {
    let d = createDragState()
    d = beginDrag(d, 10, 50)
    expect(d.dragging).toBe(true)
    d = moveDrag(d, 60, 50)
    expect(d.distance).toBeCloseTo(50, 0)
    d = endDrag(d, 40)
    expect(d.completed).toBe(true)
    expect(d.dragging).toBe(false)
  })

  it('does not complete under the threshold', () => {
    let d = createDragState()
    d = beginDrag(d, 10, 50)
    d = moveDrag(d, 20, 50)
    d = endDrag(d, 40)
    expect(d.completed).toBe(false)
  })

  it('ignores moves when not dragging', () => {
    const d = createDragState()
    expect(moveDrag(d, 100, 100)).toBe(d)
  })
})

describe('metrics', () => {
  it('counts buttons, wheel and the rest', () => {
    const mm = computeMouseMetrics({
      testedButtons: new Set([0, 1, 2]),
      presentButtons: 5,
      testedWheel: new Set(['up', 'down']),
      polling: { samples: [1, 2, 3], intervals: [1], medianHz: 1000, nearestRate: 1000 },
      chatterCount: 0,
      minClickIntervalMs: 80,
      dragOk: true,
    })
    expect(mm.buttonsTested).toBe(3)
    expect(mm.allButtons).toBe(false)
    expect(mm.wheelDirections).toBe(2)
    // M1: up + down are the required pair, and both were seen.
    expect(mm.requiredWheelTested).toBe(2)
    expect(mm.requiredWheelTotal).toBe(2)
    expect(mm.allRequiredWheel).toBe(true)
    expect(mm.optionalWheelTested).toBe(0)
    expect(mm.pollingHz).toBe(1000)
    expect(mm.nearestRate).toBe(1000)
    expect(mm.dragOk).toBe(true)
    expect(mm.samples).toBe(3)
  })

  it('allButtons is true only when every present button is tested', () => {
    const mm = computeMouseMetrics({
      testedButtons: new Set([0, 1, 2]),
      presentButtons: 3,
      testedWheel: new Set(),
      polling: { samples: [], intervals: [], medianHz: null, nearestRate: null },
      chatterCount: 0,
      minClickIntervalMs: null,
      dragOk: false,
    })
    expect(mm.allButtons).toBe(true)
  })

  // M1: the wheel gate is up + down. A tilt-only wheel is optional and does
  // not satisfy it; up alone does not either.
  it('M1: required wheel is up + down, tilt is optional', () => {
    const base = {
      testedButtons: new Set([0, 2]),
      presentButtons: 5,
      polling: { samples: [], intervals: [], medianHz: null, nearestRate: null },
      chatterCount: 0,
      minClickIntervalMs: null,
      dragOk: false,
    }
    const tiltOnly = computeMouseMetrics({ ...base, testedWheel: new Set(['left', 'right']) })
    expect(tiltOnly.requiredWheelTested).toBe(0)
    expect(tiltOnly.allRequiredWheel).toBe(false)
    expect(tiltOnly.optionalWheelTested).toBe(2)

    const upOnly = computeMouseMetrics({ ...base, testedWheel: new Set(['up']) })
    expect(upOnly.requiredWheelTested).toBe(1)
    expect(upOnly.allRequiredWheel).toBe(false)

    const upAndDown = computeMouseMetrics({ ...base, testedWheel: new Set(['up', 'down']) })
    expect(upAndDown.allRequiredWheel).toBe(true)
    expect(upAndDown.optionalWheelTested).toBe(0)

    const allFour = computeMouseMetrics({
      ...base,
      testedWheel: new Set(['up', 'down', 'left', 'right']),
    })
    expect(allFour.allRequiredWheel).toBe(true)
    expect(allFour.optionalWheelTested).toBe(2)
    expect(allFour.wheelDirections).toBe(4)
  })

  // U1: left + right are the only REQUIRED buttons. Middle/back/forward are
  // optional: recorded, never missing, never a gate.
  it('U1: required buttons are left and right only', () => {
    const mm = computeMouseMetrics({
      testedButtons: new Set([0, 2]),
      presentButtons: 5,
      testedWheel: new Set(),
      polling: { samples: [], intervals: [], medianHz: null, nearestRate: null },
      chatterCount: 0,
      minClickIntervalMs: null,
      dragOk: false,
    })
    expect(mm.requiredTotal).toBe(2)
    expect(mm.requiredTested).toBe(2)
    expect(mm.allRequired).toBe(true)
    // two of five present buttons pressed -> no optional press, none missing
    expect(mm.optionalTested).toBe(0)
    expect(mm.buttonsTested).toBe(2)
  })

  it('U1: a middle/back/forward press is optional and never blocks', () => {
    const mm = computeMouseMetrics({
      testedButtons: new Set([0, 2, 1]),
      presentButtons: 5,
      testedWheel: new Set(),
      polling: { samples: [], intervals: [], medianHz: null, nearestRate: null },
      chatterCount: 0,
      minClickIntervalMs: null,
      dragOk: false,
    })
    expect(mm.allRequired).toBe(true)
    expect(mm.optionalTested).toBe(1)
    // allButtons stays false (3 of 5) but is informational only
    expect(mm.allButtons).toBe(false)
  })

  it('U1: missing left or right still blocks Pass', () => {
    const only = (tested: number[]) =>
      computeMouseMetrics({
        testedButtons: new Set(tested),
        presentButtons: 5,
        testedWheel: new Set(),
        polling: { samples: [], intervals: [], medianHz: null, nearestRate: null },
        chatterCount: 0,
        minClickIntervalMs: null,
        dragOk: false,
      })
    expect(only([0]).allRequired).toBe(false)
    expect(only([2]).allRequired).toBe(false)
    expect(only([1, 3, 4]).allRequired).toBe(false)
    expect(only([0, 2]).allRequired).toBe(true)
  })
})

describe('formatNumber', () => {
  it('renders an em dash for unknown values', () => {
    expect(formatNumber(null)).toBe('—')
    expect(formatNumber(undefined)).toBe('—')
    expect(formatNumber(Number.NaN)).toBe('—')
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe('—')
  })

  it('formats finite numbers', () => {
    expect(formatNumber(1234.5)).toBe('1,234.5')
  })
})
