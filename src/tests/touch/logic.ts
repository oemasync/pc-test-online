// Framework-free logic for the touch test module.
// No Vue imports, no src/core imports.

export const GRID_COLUMNS = 12
export const GRID_ROWS = 8
export const GRID_CELLS = GRID_COLUMNS * GRID_ROWS

/** How many centre targets the precision sub-test uses (3x3). */
export const PRECISION_TARGETS = 9

export interface NormalizedPoint {
  readonly x: number
  readonly y: number
}

export interface GridShape {
  readonly rows: number
  readonly cols: number
}

export interface CoverageGrid extends GridShape {
  readonly hit: readonly boolean[]
}

export interface CoverageState {
  readonly grid: CoverageGrid
  readonly last: ReadonlyMap<number, { row: number; col: number }>
}

export interface PointerSample extends NormalizedPoint {
  readonly pointerId: number
  readonly pointerType?: string
  readonly timestamp?: number
}

export interface PointerTrackerState {
  readonly active: ReadonlyMap<number, PointerSample>
  readonly maxSimultaneous: number
}

export type CoverageAction =
  | { readonly type: 'reset'; readonly rows: number; readonly cols: number }
  | { readonly type: 'markPath'; readonly samples: readonly PointerSample[] }
  | { readonly type: 'end'; readonly pointerId: number }

export type PointerAction =
  | { readonly type: 'down'; readonly sample: PointerSample }
  | { readonly type: 'move'; readonly sample: PointerSample }
  | { readonly type: 'up'; readonly pointerId: number }
  | { readonly type: 'cancel'; readonly pointerId: number }
  | { readonly type: 'clear' }

export function createCoverageGrid(rows: number, cols: number): CoverageGrid {
  const r = Math.max(0, Math.trunc(rows))
  const c = Math.max(0, Math.trunc(cols))
  return { rows: r, cols: c, hit: new Array<boolean>(r * c).fill(false) }
}

export function createCoverageState(rows: number, cols: number): CoverageState {
  return { grid: createCoverageGrid(rows, cols), last: new Map() }
}

export function pointToCell(
  x: number,
  y: number,
  rows: number,
  cols: number,
): { row: number; col: number } | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  if (x < 0 || x > 1 || y < 0 || y > 1) return null
  if (rows <= 0 || cols <= 0) return null
  const col = Math.min(cols - 1, Math.floor(x * cols))
  const row = Math.min(rows - 1, Math.floor(y * rows))
  return { row, col }
}

/** Every cell a straight line crosses, in order, so fast swipes leave no holes.
 *  Coordinates are cell indices in a rows x cols grid, not fractions. */
export function lineCells(
  from: { row: number; col: number },
  to: { row: number; col: number },
  rows: number,
  cols: number,
): { row: number; col: number }[] {
  const steps = Math.max(Math.abs(to.col - from.col), Math.abs(to.row - from.row), 1)
  const count = Math.ceil(steps * 2)
  const cells: { row: number; col: number }[] = []
  for (let i = 0; i <= count; i += 1) {
    const t = i / count
    const col = Math.min(cols - 1, Math.max(0, Math.round(from.col + (to.col - from.col) * t)))
    const row = Math.min(rows - 1, Math.max(0, Math.round(from.row + (to.row - from.row) * t)))
    cells.push({ row, col })
  }
  return cells
}

/** Paint every cell the pointer path crosses; a path never connects two pointers. */
export function markPath(state: CoverageState, samples: readonly PointerSample[]): CoverageState {
  if (samples.length === 0) return state
  const { rows, cols } = state.grid
  const hit = state.grid.hit.slice()
  const last = new Map(state.last)

  for (const sample of samples) {
    const cell = pointToCell(sample.x, sample.y, rows, cols)
    if (!cell) {
      last.delete(sample.pointerId)
      continue
    }
    const previous = last.get(sample.pointerId)
    if (previous) {
      const path = lineCells(previous, cell, rows, cols)
      for (const step of path) {
        hit[step.row * cols + step.col] = true
      }
    }
    hit[cell.row * cols + cell.col] = true
    last.set(sample.pointerId, cell)
  }

  return { grid: { rows, cols, hit }, last }
}

export function coveredCount(grid: CoverageGrid): number {
  return grid.hit.reduce((sum, cell) => sum + (cell ? 1 : 0), 0)
}

export function coverageRatio(grid: CoverageGrid): number {
  const total = grid.rows * grid.cols
  if (total === 0) return 0
  return coveredCount(grid) / total
}

export function coverageReducer(state: CoverageState, action: CoverageAction): CoverageState {
  switch (action.type) {
    case 'reset':
      return createCoverageState(action.rows, action.cols)
    case 'markPath':
      return markPath(state, action.samples)
    case 'end': {
      if (!state.last.has(action.pointerId)) return state
      const last = new Map(state.last)
      last.delete(action.pointerId)
      return { grid: state.grid, last }
    }
    default:
      return state
  }
}

export function createPointerTracker(): PointerTrackerState {
  return { active: new Map(), maxSimultaneous: 0 }
}

export function pointerTrackerReducer(
  state: PointerTrackerState,
  action: PointerAction,
): PointerTrackerState {
  switch (action.type) {
    case 'down': {
      const active = new Map(state.active)
      active.set(action.sample.pointerId, action.sample)
      return {
        active,
        maxSimultaneous: Math.max(state.maxSimultaneous, active.size),
      }
    }
    case 'move': {
      if (!state.active.has(action.sample.pointerId)) return state
      const active = new Map(state.active)
      active.set(action.sample.pointerId, action.sample)
      return { active, maxSimultaneous: state.maxSimultaneous }
    }
    case 'up':
    case 'cancel': {
      if (!state.active.has(action.pointerId)) return state
      const active = new Map(state.active)
      active.delete(action.pointerId)
      return { active, maxSimultaneous: state.maxSimultaneous }
    }
    case 'clear':
      return { active: new Map(), maxSimultaneous: state.maxSimultaneous }
    default:
      return state
  }
}

export function isTouchSupported(maxTouchPoints: number): boolean {
  return maxTouchPoints > 0
}

export interface TouchSample extends NormalizedPoint {
  readonly pointerId: number
  readonly pointerType: string
  readonly pressure: number
  readonly tiltX: number
  readonly tiltY: number
  readonly twist: number
  readonly width: number
  readonly height: number
}

export interface CoverageSummary {
  readonly covered: number
  readonly total: number
  readonly ratio: number
  readonly deadZones: number
}

export function coverageSummary(grid: CoverageGrid): CoverageSummary {
  const total = grid.rows * grid.cols
  const covered = coveredCount(grid)
  return {
    covered,
    total,
    ratio: total === 0 ? 0 : covered / total,
    deadZones: total - covered,
  }
}

export interface PrecisionResult {
  readonly averageOffset: number
  readonly taps: number
}

/** Mean distance in px from each target centre to the nearest tap. */
export function precisionOffset(
  targets: readonly NormalizedPoint[],
  taps: readonly NormalizedPoint[],
  tolerance = 24,
): PrecisionResult {
  if (targets.length === 0 || taps.length === 0) {
    return { averageOffset: Number.NaN, taps: 0 }
  }
  let total = 0
  let counted = 0
  for (const target of targets) {
    let best = Number.POSITIVE_INFINITY
    for (const tap of taps) {
      const distance = Math.hypot(tap.x - target.x, tap.y - target.y)
      if (distance < best) best = distance
    }
    if (best <= tolerance) {
      total += best
      counted += 1
    }
  }
  if (counted === 0) return { averageOffset: Number.NaN, taps: 0 }
  return { averageOffset: total / counted, taps: counted }
}

/** The measured surface size, in CSS pixels. */
export interface SurfaceSize {
  readonly width: number
  readonly height: number
}

/**
 * The precision offset in real pixels. `precisionOffset` works on 0..1
 * fractions of the surface, so the same fraction is 0.02 on a 100 px surface
 * and 20 px on a 1000 px one: scale each axis by the measured surface size
 * before reporting, or the reading is a unitless fraction labelled "px".
 */
export function precisionInPixels(
  targets: readonly NormalizedPoint[],
  taps: readonly NormalizedPoint[],
  surface: SurfaceSize,
  tolerance = 0.06,
): PrecisionResult {
  // Before the first resize emit (or when the canvas has no layout) the
  // surface measures 0 x 0. Every distance would scale to 0 and the reading
  // would be a "perfect" 0.0 px, so report no evidence instead.
  if (!(surface.width > 0) || !(surface.height > 0)) {
    return { averageOffset: Number.NaN, taps: 0 }
  }
  // Each axis is scaled by its own measured size, then the pixel offsets are
  // combined: a fraction of a 1000x500 surface is not the same distance as
  // the same fraction of a 1000x1000 one. The tolerance scales the same way,
  // or a tap that was in range as a fraction falls out of range in pixels.
  // `tolerance` is a fraction of the surface diagonal (the same fraction
  // `precisionOffset` applies in normalized space), converted to pixels here.
  const tolerancePx = tolerance * Math.hypot(surface.width, surface.height)
  let total = 0
  let counted = 0
  for (const target of targets) {
    let best = Number.POSITIVE_INFINITY
    for (const tap of taps) {
      const dx = (tap.x - target.x) * surface.width
      const dy = (tap.y - target.y) * surface.height
      const distance = Math.hypot(dx, dy)
      if (distance < best) best = distance
    }
    if (best <= tolerancePx) {
      total += best
      counted += 1
    }
  }
  if (counted === 0) return { averageOffset: Number.NaN, taps: 0 }
  return { averageOffset: total / counted, taps: counted }
}

/** 3x3 target centres as fractions of the surface. */
export function precisionTargets(): NormalizedPoint[] {
  const points: NormalizedPoint[] = []
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 3; column += 1) {
      points.push({ x: (column + 1) / 4, y: (row + 1) / 4 })
    }
  }
  return points
}

export function hasPen(seen: readonly string[]): boolean {
  return seen.includes('pen')
}

export interface VerdictInput {
  readonly covered: number
  readonly total: number
  readonly maxTouches: number
  /** The technician pressed Done: the sweep is over and a verdict is due. */
  readonly finished: boolean
}

export interface Verdict {
  readonly verdict: 'pass' | 'fail'
  readonly reasonKey: string
  readonly params: Record<string, string | number>
}

/**
 * Suggest a verdict only once enough evidence exists. Never auto-concludes.
 *
 * `finished` is the technician's Done: before it the sweep is still running and
 * there is no verdict to offer. Afterwards every cell must be painted (pass,
 * with at least two simultaneous touches) or the unpainted cells are reported
 * as a fail.
 *
 * The verdict is decided from `covered`/`total` alone. Deriving dead zones as
 * `total - covered` (as `coverageSummary` does) and then testing
 * `coverage >= 1 && deadZones > 0` made the fail arm unreachable: full coverage
 * implied zero dead zones, so the module could only ever pass or stay silent.
 */
export function evaluateVerdict(input: VerdictInput): Verdict | null {
  if (!input.finished) return null
  const deadZones = input.total - input.covered
  if (deadZones > 0) {
    return {
      verdict: 'fail',
      reasonKey: 'tests.touch.verdict.deadZones',
      params: { count: deadZones },
    }
  }
  if (input.maxTouches >= 2) {
    return {
      verdict: 'pass',
      reasonKey: 'tests.touch.verdict.pass',
      params: {},
    }
  }
  return null
}

/**
 * D3: the phone/tablet pass rule. A finger is a blunt instrument and the edge
 * cells are the hardest to reach, so a phone sweep passes at 98% coverage with
 * at least two simultaneous touches; the pen is optional and never required.
 *
 * Desktop keeps `evaluateVerdict` (every cell, no threshold) unchanged.
 */
export const PHONE_COVERAGE_THRESHOLD = 0.98

export function evaluatePhoneVerdict(input: VerdictInput): Verdict | null {
  if (!input.finished) return null
  const total = input.total
  const covered = Math.min(input.covered, total)
  if (total === 0) return null
  const ratio = covered / total
  if (ratio + 1e-9 < PHONE_COVERAGE_THRESHOLD) {
    return {
      verdict: 'fail',
      reasonKey: 'tests.touch.verdict.deadZones',
      params: { count: total - covered },
    }
  }
  if (input.maxTouches >= 2) {
    return {
      verdict: 'pass',
      // Not "responds everywhere": at 98% a cell may still be dead, and the
      // sentence has to say what was actually measured.
      reasonKey: 'tests.touch.verdict.passPhone',
      params: { coverage: Math.floor(ratio * 100) },
    }
  }
  return null
}

/** Pointer-ring colour for a pointerId, cycling the data-series tokens. */
export function pointerColour(pointerId: number): string {
  const palette = [
    'var(--color-accent)',
    'var(--color-data-2)',
    'var(--color-data-3)',
    'var(--color-success)',
    'var(--color-warning)',
    'var(--color-data-4)',
  ]
  const index = Math.abs(Math.trunc(pointerId)) % palette.length
  return palette[index] ?? palette[0]!
}
