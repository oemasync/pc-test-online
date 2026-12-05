// Framework-free measurement helpers for the mouse test module.
// Pure functions only: no Vue, no imports from src/core.

export const CHATTER_THRESHOLD_MS = 30
export const DOUBLE_CLICK_MAX_MS = 500

export const BUTTON_COUNT = 5
export const BUTTON_LEFT = 0
export const BUTTON_MIDDLE = 1
export const BUTTON_RIGHT = 2
export const BUTTON_BACK = 3
export const BUTTON_FORWARD = 4
export const WHEEL_DIRECTIONS = 4

export interface ClickRecord {
  button: number
  /** performance.now() of the mousedown. */
  timestamp: number
}

export interface ChatterEvent {
  button: number
  /** Interval to the previous click of the same button, ms. */
  intervalMs: number
  timestamp: number
}

export interface WheelRecord {
  direction: 'up' | 'down' | 'left' | 'right'
  deltaMode: number
  timestamp: number
}

export type DeltaMode = 0 | 1 | 2

/** Classify a wheel event into a direction, or null for a zero delta. */
export function wheelDirection(deltaX: number, deltaY: number): WheelRecord['direction'] | null {
  if (deltaY === 0 && deltaX === 0) return null
  if (Math.abs(deltaY) >= Math.abs(deltaX)) return deltaY < 0 ? 'up' : 'down'
  return deltaX < 0 ? 'left' : 'right'
}

export function normalizeDeltaMode(mode: number): DeltaMode {
  if (mode === 1 || mode === 2) return mode
  return 0
}

export function deltaModeLabel(mode: number): string {
  switch (mode) {
    case 1:
      return 'lines'
    case 2:
      return 'pages'
    default:
      return 'pixels'
  }
}

/** Nearest standard polling rate, capped at 4000 Hz. */
export const STANDARD_RATES = [125, 250, 500, 1000, 2000, 4000]

export function nearestStandardRate(hz: number): number {
  if (!Number.isFinite(hz) || hz <= 0) return 125
  let best = STANDARD_RATES[0]!
  let bestDist = Math.abs(hz - best)
  for (const r of STANDARD_RATES) {
    const d = Math.abs(hz - r)
    if (d < bestDist) {
      best = r
      bestDist = d
    }
  }
  return best
}

/** Median of a numeric list, or null when empty. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[mid]!
  return (sorted[mid - 1]! + sorted[mid]!) / 2
}

export interface PollingWindow {
  /** Coalesced sample timestamps (ms), oldest first. */
  samples: number[]
  /** Inter-sample intervals (ms) derived from consecutive samples. */
  intervals: number[]
  medianHz: number | null
  nearestRate: number | null
}

/** Keep only samples within the last `windowMs`; recompute the estimate. */
export function pushSample(
  samples: readonly number[],
  timestamp: number,
  windowMs = 5000,
): PollingWindow {
  const kept = [...samples, timestamp].filter((t) => timestamp - t <= windowMs)
  const intervals: number[] = []
  for (let i = 1; i < kept.length; i += 1) {
    const dt = kept[i]! - kept[i - 1]!
    if (dt > 0) intervals.push(dt)
  }
  // Ignore the interval that spans an idle gap (a human pause, not a poll rate).
  // A 1000 Hz mouse polls every 1 ms, so anything over 50 ms is a gap.
  const usable = intervals.filter((d) => d < 50)
  const medMs = median(usable)
  const hz = medMs && medMs > 0 ? 1000 / medMs : null
  return {
    samples: kept,
    intervals: usable,
    medianHz: hz,
    nearestRate: hz === null ? null : nearestStandardRate(hz),
  }
}

export interface ClickTimeline {
  /** Click intervals (ms) for the double-click target, newest last. */
  intervals: number[]
  /** Intervals below the chatter threshold. */
  chatter: ChatterEvent[]
  /** The most recent interval, or null. */
  last: number | null
  /** Smallest interval seen, or null. */
  min: number | null
  /** Timestamp of the most recent click per button; empty before the first. */
  lastAt: ReadonlyMap<number, number>
}

export function createClickTimeline(): ClickTimeline {
  return { intervals: [], chatter: [], last: null, min: null, lastAt: new Map() }
}

export function pushClick(
  timeline: ClickTimeline,
  button: number,
  timestamp: number,
  threshold = CHATTER_THRESHOLD_MS,
): ClickTimeline {
  // Keyed by button: switch bounce is per button, so a left click followed
  // quickly by a right click is two buttons pressed, never chatter.
  const last = timeline.lastAt.get(button) ?? null
  const lastAt = new Map(timeline.lastAt).set(button, timestamp)
  const interval = last === null ? null : timestamp - last
  if (interval === null || interval < 0) {
    return { ...timeline, lastAt }
  }
  const chatter =
    interval < threshold
      ? [...timeline.chatter, { button, intervalMs: interval, timestamp }].slice(-50)
      : timeline.chatter
  return {
    intervals: [...timeline.intervals, interval].slice(-50),
    chatter,
    last: interval,
    min: timeline.min === null ? interval : Math.min(timeline.min, interval),
    lastAt,
  }
}

export interface DragState {
  /** Pointer position at drag start. */
  startX: number
  startY: number
  /** Current pointer position. */
  x: number
  y: number
  dragging: boolean
  completed: boolean
  distance: number
}

export function createDragState(): DragState {
  return { startX: 0, startY: 0, x: 0, y: 0, dragging: false, completed: false, distance: 0 }
}

export function beginDrag(state: DragState, x: number, y: number): DragState {
  return { ...state, startX: x, startY: y, x, y, dragging: true, completed: false, distance: 0 }
}

export function moveDrag(state: DragState, x: number, y: number): DragState {
  if (!state.dragging) return state
  return { ...state, x, y, distance: Math.hypot(x - state.startX, y - state.startY) }
}

export function endDrag(state: DragState, threshold = 40): DragState {
  if (!state.dragging) return state
  return { ...state, dragging: false, completed: state.distance >= threshold }
}

export interface MouseMetrics {
  buttonsTested: number
  buttonsTotal: number
  allButtons: boolean
  /** U1: left + right are the only REQUIRED buttons. */
  requiredTested: number
  requiredTotal: number
  allRequired: boolean
  /** Buttons pressed beyond the required two (middle/back/forward). */
  optionalTested: number
  wheelDirections: number
  wheelTotal: number
  /** M1: how many of the two REQUIRED wheel directions (up, down) were seen. */
  requiredWheelTested: number
  requiredWheelTotal: number
  allRequiredWheel: boolean
  /** Wheel directions beyond the required two (left/right tilt). */
  optionalWheelTested: number
  pollingHz: number | null
  nearestRate: number | null
  chatterCount: number
  minClickIntervalMs: number | null
  dragOk: boolean
  samples: number
}

/** U1: the buttons every mouse has. Pass needs these two and nothing else. */
export const REQUIRED_BUTTONS: readonly number[] = [BUTTON_LEFT, BUTTON_RIGHT]

/**
 * M1: the wheel directions Pass needs — up and down. A horizontal tilt is a
 * separate, optional pair: plenty of mice have no tilt at all, so it is shown
 * and measured but never blocks Pass.
 */
export const REQUIRED_WHEEL: readonly WheelRecord['direction'][] = ['up', 'down']

export function computeMouseMetrics(input: {
  testedButtons: ReadonlySet<number>
  presentButtons: number
  testedWheel: ReadonlySet<string>
  polling: PollingWindow
  chatterCount: number
  minClickIntervalMs: number | null
  dragOk: boolean
}): MouseMetrics {
  const buttonsTested = input.testedButtons.size
  const requiredTested = REQUIRED_BUTTONS.filter((b) => input.testedButtons.has(b)).length
  return {
    buttonsTested,
    buttonsTotal: input.presentButtons,
    allButtons: buttonsTested >= input.presentButtons,
    requiredTested,
    requiredTotal: REQUIRED_BUTTONS.length,
    allRequired: requiredTested >= REQUIRED_BUTTONS.length,
    optionalTested: Math.max(0, buttonsTested - requiredTested),
    wheelDirections: input.testedWheel.size,
    wheelTotal: WHEEL_DIRECTIONS,
    requiredWheelTested: REQUIRED_WHEEL.filter((d) => input.testedWheel.has(d)).length,
    requiredWheelTotal: REQUIRED_WHEEL.length,
    allRequiredWheel: REQUIRED_WHEEL.every((d) => input.testedWheel.has(d)),
    optionalWheelTested: Math.max(
      0,
      input.testedWheel.size - REQUIRED_WHEEL.filter((d) => input.testedWheel.has(d)).length,
    ),
    pollingHz: input.polling.medianHz,
    nearestRate: input.polling.nearestRate,
    chatterCount: input.chatterCount,
    minClickIntervalMs: input.minClickIntervalMs,
    dragOk: input.dragOk,
    samples: input.polling.samples.length,
  }
}

/** Format a number for display: em dash when unknown, clamped locale string. */
export function formatNumber(value: number | null | undefined, locale = 'en-US'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)
}
