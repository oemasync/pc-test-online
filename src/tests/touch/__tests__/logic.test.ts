import { describe, it, expect } from 'vitest'
import {
  GRID_COLUMNS,
  GRID_ROWS,
  coveredCount,
  coverageRatio,
  coverageReducer,
  coverageSummary,
  createCoverageGrid,
  createCoverageState,
  createPointerTracker,
  evaluatePhoneVerdict,
  evaluateVerdict,
  hasPen,
  isTouchSupported,
  lineCells,
  markPath,
  pointerColour,
  pointerTrackerReducer,
  pointToCell,
  precisionOffset,
  precisionInPixels,
  precisionTargets,
} from '../logic'
import type { PointerSample } from '../logic'

function sample(pointerId: number, x: number, y: number, pointerType = 'touch'): PointerSample {
  return { pointerId, x, y, pointerType, timestamp: 0 }
}

describe('coverage grid', () => {
  it('creates a grid with all cells false', () => {
    const grid = createCoverageGrid(24, 40)
    expect(grid.hit.every((h) => h === false)).toBe(true)
    expect(grid.rows).toBe(24)
    expect(grid.cols).toBe(40)
    expect(grid.hit).toHaveLength(960)
  })

  it('pointToCell maps normalized coordinates', () => {
    expect(pointToCell(0, 0, 24, 40)).toEqual({ row: 0, col: 0 })
    expect(pointToCell(0.5, 0.5, 24, 40)).toEqual({ row: 12, col: 20 })
    expect(pointToCell(0.99, 0.99, 24, 40)).toEqual({ row: 23, col: 39 })
  })

  it('pointToCell returns null outside', () => {
    expect(pointToCell(-0.1, 0.5, 24, 40)).toBeNull()
    expect(pointToCell(0.5, 1.1, 24, 40)).toBeNull()
    expect(pointToCell(Number.NaN, 0.5, 24, 40)).toBeNull()
  })

  it('pointToCell includes the right/bottom edge', () => {
    expect(pointToCell(1, 1, 24, 40)).toEqual({ row: 23, col: 39 })
  })

  it('lineCells covers a straight horizontal', () => {
    const cells = lineCells({ row: 4, col: 0 }, { row: 4, col: 11 }, 8, 12)
    const rows = new Set(cells.map((c) => c.row))
    expect(rows.size).toBe(1)
    expect(cells).toHaveLength(23)
    expect(cells[0]).toEqual({ row: 4, col: 0 })
    expect(cells[cells.length - 1]).toEqual({ row: 4, col: 11 })
  })

  it('lineCells covers a diagonal', () => {
    const cells = lineCells({ row: 0, col: 0 }, { row: 7, col: 11 }, 8, 12)
    const cols = new Set(cells.map((c) => c.col))
    expect(cols.size).toBe(12)
    expect(cells[cells.length - 1]).toEqual({ row: 7, col: 11 })
  })

  it('markPath covers a 100-point path on 40x24', () => {
    let state = createCoverageState(24, 40)
    for (let i = 0; i <= 100; i += 1) {
      const t = i / 100
      state = coverageReducer(state, {
        type: 'markPath',
        samples: [sample(1, t, 0.5)],
      })
    }
    expect(coverageRatio(state.grid)).toBeGreaterThan(0.02)
    expect(coveredCount(state.grid)).toBeGreaterThan(10)
  })

  it('two simultaneous pointers far apart do not fill between them', () => {
    let state = createCoverageState(24, 40)
    state = coverageReducer(state, {
      type: 'markPath',
      samples: [sample(1, 0.1, 0.5), sample(2, 0.9, 0.5)],
    })
    const ratio = coverageRatio(state.grid)
    expect(ratio).toBeGreaterThan(0)
    expect(ratio).toBeLessThan(0.1)
  })

  it('markPath with empty samples returns the same state', () => {
    const state = createCoverageState(24, 40)
    expect(markPath(state, [])).toBe(state)
  })

  it('markPath interpolates a single finger path', () => {
    let state = createCoverageState(24, 40)
    state = markPath(state, [sample(1, 0.1, 0.1)])
    state = markPath(state, [sample(1, 0.9, 0.1)])
    expect(coveredCount(state.grid)).toBeGreaterThan(5)
  })

  it('consecutive batches from one pointer fill between them', () => {
    let state = createCoverageState(24, 40)
    state = markPath(state, [sample(1, 0.1, 0.5)])
    const before = coveredCount(state.grid)
    state = markPath(state, [sample(1, 0.9, 0.5)])
    expect(coveredCount(state.grid)).toBeGreaterThan(before + 5)
  })

  it('end forgets last cell so the next touch does not connect', () => {
    let state = createCoverageState(24, 40)
    state = markPath(state, [sample(1, 0.1, 0.5)])
    state = coverageReducer(state, { type: 'end', pointerId: 1 })
    const before = coveredCount(state.grid)
    state = markPath(state, [sample(1, 0.9, 0.5)])
    // Only the destination cell is painted: no bridging line.
    expect(coveredCount(state.grid)).toBe(before + 1)
  })

  it('interleaved pointers across batches never connect', () => {
    let state = createCoverageState(24, 40)
    state = markPath(state, [sample(1, 0.1, 0.1), sample(2, 0.1, 0.9)])
    state = markPath(state, [sample(1, 0.9, 0.1), sample(2, 0.9, 0.9)])
    const ratio = coverageRatio(state.grid)
    expect(ratio).toBeLessThan(0.2)
    expect(ratio).toBeGreaterThan(0)
  })

  it('coverageReducer reset/markPath', () => {
    let state = createCoverageState(24, 40)
    state = coverageReducer(state, { type: 'markPath', samples: [sample(1, 0.5, 0.5)] })
    expect(coveredCount(state.grid)).toBeGreaterThan(0)
    state = coverageReducer(state, { type: 'reset', rows: 8, cols: 12 })
    expect(coveredCount(state.grid)).toBe(0)
    expect(state.grid.rows).toBe(8)
  })

  it('coverageRatio reaches 1 when all cells covered', () => {
    let state = createCoverageState(2, 2)
    state = markPath(state, [
      sample(1, 0.1, 0.1),
      sample(1, 0.9, 0.1),
      sample(1, 0.9, 0.9),
      sample(1, 0.1, 0.9),
      sample(1, 0.1, 0.1),
    ])
    expect(coverageRatio(state.grid)).toBe(1)
  })

  it('pointToCell returns null for y out of range', () => {
    expect(pointToCell(0.5, 2, 24, 40)).toBeNull()
  })

  it('coverageRatio returns 0 for an empty grid', () => {
    expect(coverageRatio(createCoverageGrid(0, 0))).toBe(0)
  })

  it('summary reports covered, total and dead zones', () => {
    let state = createCoverageState(8, 12)
    state = markPath(state, [sample(1, 0.1, 0.1)])
    const summary = coverageSummary(state.grid)
    expect(summary.total).toBe(GRID_ROWS * GRID_COLUMNS)
    expect(summary.covered).toBeGreaterThan(0)
    expect(summary.deadZones).toBe(summary.total - summary.covered)
    expect(summary.ratio).toBeCloseTo(summary.covered / summary.total, 6)
  })
})

describe('pointer tracker', () => {
  it('starts empty', () => {
    const state = createPointerTracker()
    expect(state.active.size).toBe(0)
    expect(state.maxSimultaneous).toBe(0)
  })

  it('down adds and updates max', () => {
    let state = createPointerTracker()
    state = pointerTrackerReducer(state, { type: 'down', sample: sample(1, 0.1, 0.1) })
    state = pointerTrackerReducer(state, { type: 'down', sample: sample(2, 0.2, 0.2) })
    expect(state.active.size).toBe(2)
    expect(state.maxSimultaneous).toBe(2)
  })

  it('max stays after removal', () => {
    let state = createPointerTracker()
    state = pointerTrackerReducer(state, { type: 'down', sample: sample(1, 0.1, 0.1) })
    state = pointerTrackerReducer(state, { type: 'down', sample: sample(2, 0.2, 0.2) })
    state = pointerTrackerReducer(state, { type: 'up', pointerId: 1 })
    expect(state.maxSimultaneous).toBe(2)
    expect(state.active.size).toBe(1)
  })

  it('move updates existing only', () => {
    let state = createPointerTracker()
    state = pointerTrackerReducer(state, { type: 'down', sample: sample(1, 0.1, 0.1) })
    state = pointerTrackerReducer(state, { type: 'move', sample: sample(1, 0.5, 0.5) })
    expect(state.active.get(1)?.x).toBe(0.5)
    const untouched = pointerTrackerReducer(state, { type: 'move', sample: sample(9, 0.5, 0.5) })
    expect(untouched).toBe(state)
  })

  it('cancel and clear', () => {
    let state = createPointerTracker()
    state = pointerTrackerReducer(state, { type: 'down', sample: sample(1, 0.1, 0.1) })
    state = pointerTrackerReducer(state, { type: 'cancel', pointerId: 1 })
    expect(state.active.size).toBe(0)
    state = pointerTrackerReducer(state, { type: 'down', sample: sample(2, 0.1, 0.1) })
    state = pointerTrackerReducer(state, { type: 'clear' })
    expect(state.active.size).toBe(0)
  })

  it('up on unknown pointer is no-op', () => {
    const state = createPointerTracker()
    expect(pointerTrackerReducer(state, { type: 'up', pointerId: 5 })).toBe(state)
  })

  it('clear preserves maxSimultaneous', () => {
    let state = createPointerTracker()
    state = pointerTrackerReducer(state, { type: 'down', sample: sample(1, 0.1, 0.1) })
    state = pointerTrackerReducer(state, { type: 'clear' })
    expect(state.maxSimultaneous).toBe(1)
  })

  it('pen pointer type accepted', () => {
    let state = createPointerTracker()
    state = pointerTrackerReducer(state, {
      type: 'down',
      sample: sample(7, 0.4, 0.4, 'pen'),
    })
    expect(state.active.get(7)?.pointerType).toBe('pen')
  })
})

describe('support', () => {
  it('isTouchSupported', () => {
    expect(isTouchSupported(0)).toBe(false)
    expect(isTouchSupported(5)).toBe(true)
  })

  it('hasPen only when a pen was seen', () => {
    expect(hasPen([])).toBe(false)
    expect(hasPen(['touch'])).toBe(false)
    expect(hasPen(['touch', 'pen'])).toBe(true)
  })
})

describe('precision', () => {
  it('returns nine target centres in the middle of each cell block', () => {
    const targets = precisionTargets()
    expect(targets).toHaveLength(9)
    expect(targets[0]).toEqual({ x: 0.25, y: 0.25 })
    expect(targets[8]).toEqual({ x: 0.75, y: 0.75 })
  })

  it('reports NaN when there is no evidence', () => {
    expect(precisionOffset(precisionTargets(), []).averageOffset).toBeNaN()
    expect(precisionOffset([], [{ x: 0, y: 0 }]).taps).toBe(0)
  })

  it('averages the distance from each target to the nearest tap', () => {
    const targets = precisionTargets()
    const taps = targets.map((t) => ({ x: t.x + 0.01, y: t.y }))
    const result = precisionOffset(targets, taps, 0.06)
    expect(result.taps).toBe(9)
    expect(result.averageOffset).toBeCloseTo(0.01, 6)
  })

  it('ignores taps that are too far from any target', () => {
    const result = precisionOffset(precisionTargets(), [{ x: 0.99, y: 0.99 }], 0.02)
    expect(result.taps).toBe(0)
    expect(result.averageOffset).toBeNaN()
  })

  // Finding 2: precisionOffset works on 0..1 fractions, so a 20 px error on a
  // 1000 px surface read as "0.0 px". The UI-facing reading must be real pixels.
  it('converts a fractional offset to pixels on a 1000px surface', () => {
    const targets = [{ x: 0.5, y: 0.5 }]
    const taps = [{ x: 0.52, y: 0.5 }]
    const fractional = precisionOffset(targets, taps, 0.06)
    expect(fractional.averageOffset).toBeCloseTo(0.02, 6)
    const px = precisionInPixels(targets, taps, { width: 1000, height: 1000 }, 0.06)
    expect(px.averageOffset).toBeCloseTo(20, 6)
    expect(px.taps).toBe(1)
  })

  it('scales x and y by the measured surface size independently', () => {
    const targets = [{ x: 0.5, y: 0.5 }]
    const taps = [{ x: 0.51, y: 0.53 }]
    const px = precisionInPixels(targets, taps, { width: 1000, height: 500 }, 0.06)
    // dx = 10 px, dy = 15 px -> hypot = 18.03 px
    expect(px.averageOffset).toBeCloseTo(Math.hypot(10, 15), 6)
  })

  it('reports NaN, not a perfect 0.0, when the surface has no measured size', () => {
    const targets = [{ x: 0.5, y: 0.5 }]
    const taps = [{ x: 0.5, y: 0.5 }]
    // A tap exactly on target would be 0.0 px on a real surface; with no
    // layout every distance scales to 0, which must read as no evidence.
    for (const surface of [
      { width: 0, height: 0 },
      { width: 1000, height: 0 },
      { width: 0, height: 1000 },
    ]) {
      const px = precisionInPixels(targets, taps, surface, 0.06)
      expect(px.averageOffset, JSON.stringify(surface)).toBeNaN()
      expect(px.taps).toBe(0)
    }
    // The same tap on a measured surface is a real 0.0 px.
    expect(
      precisionInPixels(targets, taps, { width: 1000, height: 1000 }, 0.06).averageOffset,
    ).toBe(0)
  })

  it('reports NaN when there is no evidence, in pixels too', () => {
    const px = precisionInPixels(precisionTargets(), [], { width: 1000, height: 1000 })
    expect(px.averageOffset).toBeNaN()
    expect(px.taps).toBe(0)
  })
})

describe('verdicts', () => {
  it('passes when the whole surface is covered with multi-touch', () => {
    expect(evaluateVerdict({ covered: 96, total: 96, maxTouches: 3, finished: true })).toEqual({
      verdict: 'pass',
      reasonKey: 'tests.touch.verdict.pass',
      params: {},
    })
  })

  // Finding 3: deadZones used to be total - covered, so `coverage >= 1` always
  // implied deadZones === 0 and the fail arm was unreachable. The verdict now
  // comes from covered/total alone, and a real fail path exists.
  it('fails when the surface is finished with cells uncovered', () => {
    const verdict = evaluateVerdict({ covered: 92, total: 96, maxTouches: 2, finished: true })
    expect(verdict).toEqual({
      verdict: 'fail',
      reasonKey: 'tests.touch.verdict.deadZones',
      params: { count: 4 },
    })
  })

  it('fails at a 50% coverage finish', () => {
    const verdict = evaluateVerdict({ covered: 48, total: 96, maxTouches: 1, finished: true })
    expect(verdict?.verdict).toBe('fail')
    expect(verdict?.params).toEqual({ count: 48 })
  })

  it('passes only when every cell is covered with multi-touch', () => {
    expect(evaluateVerdict({ covered: 96, total: 96, maxTouches: 2, finished: true })).toEqual({
      verdict: 'pass',
      reasonKey: 'tests.touch.verdict.pass',
      params: {},
    })
  })

  it('stays silent until the surface is finished', () => {
    expect(evaluateVerdict({ covered: 0, total: 96, maxTouches: 0, finished: false })).toBeNull()
    expect(evaluateVerdict({ covered: 96, total: 96, maxTouches: 1, finished: true })).toBeNull()
  })

  it('stays silent without evidence', () => {
    const total = GRID_ROWS * GRID_COLUMNS
    expect(evaluateVerdict({ covered: 0, total, maxTouches: 0, finished: false })).toBeNull()
    expect(evaluateVerdict({ covered: total, total, maxTouches: 1, finished: true })).toBeNull()
  })
})

describe('pointer colours', () => {
  it('cycles the palette deterministically per pointer id', () => {
    expect(pointerColour(0)).toBe(pointerColour(6))
    expect(pointerColour(1)).not.toBe(pointerColour(0))
    expect(pointerColour(-1)).toBe(pointerColour(1))
  })

  it('uses only design tokens', () => {
    expect(pointerColour(3)).toMatch(/^var\(--color-/)
  })

  // D3: the phone pass rule — 98% coverage and at least two simultaneous
  // touches, pen optional. Desktop's every-cell rule is untouched above.
})

describe('phone verdicts', () => {
  const total = 96

  it('passes at 95/96 with two touches, and says what was measured', () => {
    // 95/96 = 98.96%, above the 98% rule; the sentence carries the floored
    // percentage and never claims "everywhere".
    expect(evaluatePhoneVerdict({ covered: 95, total, maxTouches: 2, finished: true })).toEqual({
      verdict: 'pass',
      reasonKey: 'tests.touch.verdict.passPhone',
      params: { coverage: 98 },
    })
  })

  it('fails at 94/96 with two touches, and names the dead zones', () => {
    // 94/96 = 97.9%, below the rule. The readout floors to 97% and the verdict
    // fails: the number can never claim a pass the rule denies.
    const verdict = evaluatePhoneVerdict({ covered: 94, total, maxTouches: 2, finished: true })
    expect(verdict?.verdict).toBe('fail')
    expect(verdict?.reasonKey).toBe('tests.touch.verdict.deadZones')
    expect(verdict?.params).toEqual({ count: 2 })
  })

  it('offers nothing until Done, and nothing without two touches', () => {
    expect(
      evaluatePhoneVerdict({ covered: total, total, maxTouches: 2, finished: false }),
    ).toBeNull()
    expect(
      evaluatePhoneVerdict({ covered: total, total, maxTouches: 1, finished: true }),
    ).toBeNull()
  })

  it('never asks for a pen', () => {
    // The pen is optional: a phone with no pen still passes. Nothing in the
    // verdict input describes a pen, so no pen state can be required.
    expect(evaluatePhoneVerdict({ covered: total, total, maxTouches: 2, finished: true })).toEqual({
      verdict: 'pass',
      reasonKey: 'tests.touch.verdict.passPhone',
      params: { coverage: 100 },
    })
  })

  it('keeps the desktop rule at every cell', () => {
    // Desktop is unchanged: 95/96 is a fail there.
    expect(evaluateVerdict({ covered: 95, total, maxTouches: 2, finished: true })?.verdict).toBe(
      'fail',
    )
  })
})
