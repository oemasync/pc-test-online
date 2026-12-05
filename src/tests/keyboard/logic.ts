// Framework-free state engine for the keyboard test module.
// No Vue imports and no imports from src/core.

import type { KeyboardLayout } from './layout'

export interface KeyboardEventRecord {
  code: string
  key: string
  type: 'down' | 'up'
  /** event.timeStamp (ms, relative to the page's time origin). */
  timestamp: number
}

export interface KeyTiming {
  /** performance.now() of the current keydown, if the key is held. */
  downAt: number
  /** last keyup duration, ms. */
  lastUpMs?: number
}

export interface KeyboardState {
  /** Codes currently held. */
  pressed: Set<string>
  /** Every code ever seen (down). */
  tested: Set<string>
  /** Codes seen that are not on the chosen layout. */
  extra: Set<string>
  maxSimultaneous: number
  recentEvents: KeyboardEventRecord[]
  /** Per-code down timestamps for the keys currently held. */
  downAt: Record<string, number>
  /** Completed keydown→keyup durations, newest last (capped). */
  pressDurations: number[]
  /** Last keydown timestamp per code, for repeat/chatter detection. */
  lastDownAt: Record<string, number>
  /** Shortest interval between two keydowns of the same code. */
  fastestRepeatMs: number | null
  /** Total keydown count, for averaging. */
  downCount: number
}

export const MAX_EVENTS = 12
export const MAX_DURATIONS = 200
export const CHATTER_MS = 30

export function createKeyboardState(): KeyboardState {
  return {
    pressed: new Set<string>(),
    tested: new Set<string>(),
    extra: new Set<string>(),
    maxSimultaneous: 0,
    recentEvents: [],
    downAt: {},
    pressDurations: [],
    lastDownAt: {},
    fastestRepeatMs: null,
    downCount: 0,
  }
}

function pushEvent(state: KeyboardState, rec: KeyboardEventRecord): KeyboardEventRecord[] {
  return [rec, ...state.recentEvents].slice(0, MAX_EVENTS)
}

/**
 * Register a keydown. `code` is a KeyboardEvent.code; `layoutCodes` is the set
 * of codes on the current layout, used to bucket off-layout keys separately.
 */
export function pressKey(
  state: KeyboardState,
  code: string,
  key: string,
  timestamp: number,
  layoutCodes: ReadonlySet<string>,
): KeyboardState {
  const pressed = new Set(state.pressed)
  pressed.add(code)
  const tested = new Set(state.tested)
  tested.add(code)
  const extra = new Set(state.extra)
  if (!layoutCodes.has(code)) extra.add(code)
  else extra.delete(code)

  const downAt = { ...state.downAt, [code]: timestamp }
  const lastDownAt = { ...state.lastDownAt }
  const previous = lastDownAt[code]
  let fastestRepeatMs = state.fastestRepeatMs
  if (previous !== undefined) {
    const delta = timestamp - previous
    if (delta >= 0 && (fastestRepeatMs === null || delta < fastestRepeatMs)) {
      fastestRepeatMs = delta
    }
  }
  lastDownAt[code] = timestamp

  return {
    pressed,
    tested,
    extra,
    maxSimultaneous: Math.max(state.maxSimultaneous, pressed.size),
    recentEvents: pushEvent(state, { code, key, type: 'down', timestamp }),
    downAt,
    pressDurations: state.pressDurations,
    lastDownAt,
    fastestRepeatMs,
    downCount: state.downCount + 1,
  }
}

/** Register a keyup; records the hold duration when the key was held. */
export function releaseKey(
  state: KeyboardState,
  code: string,
  key: string,
  timestamp: number,
): KeyboardState {
  const pressed = new Set(state.pressed)
  pressed.delete(code)
  const downAt = { ...state.downAt }
  const start = downAt[code]
  delete downAt[code]
  let pressDurations = state.pressDurations
  if (start !== undefined) {
    const held = timestamp - start
    pressDurations = [...pressDurations, held].slice(-MAX_DURATIONS)
  }
  return {
    ...state,
    pressed,
    downAt,
    pressDurations,
    recentEvents: pushEvent(state, { code, key, type: 'up', timestamp }),
  }
}

export function clearEvents(state: KeyboardState): KeyboardState {
  return { ...state, recentEvents: [] }
}

/** Mean keydown→keyup duration in ms, or null with no completed presses. */
export function avgPressMs(state: KeyboardState): number | null {
  if (state.pressDurations.length === 0) return null
  const sum = state.pressDurations.reduce((a, b) => a + b, 0)
  return sum / state.pressDurations.length
}

/** True when the fastest repeat is fast enough to look like switch chatter. */
export function chatterSuspect(state: KeyboardState): boolean {
  return state.fastestRepeatMs !== null && state.fastestRepeatMs < CHATTER_MS
}

export interface KeyboardMetrics {
  tested: number
  total: number
  coverage: number
  maxRollover: number
  avgPressMs: number | null
  fastestRepeatMs: number | null
  chatter: boolean
  extraCount: number
}

export function computeMetrics(state: KeyboardState, layout: KeyboardLayout): KeyboardMetrics {
  const total = layout.scannable.length
  const tested = layout.scannable.filter((k) => state.tested.has(k.code)).length
  return {
    tested,
    total,
    coverage: total === 0 ? 0 : (tested / total) * 100,
    maxRollover: state.maxSimultaneous,
    avgPressMs: avgPressMs(state),
    fastestRepeatMs: state.fastestRepeatMs,
    chatter: chatterSuspect(state),
    extraCount: state.extra.size,
  }
}

// ---------- key handling policy ----------

/** Keys whose default action would scroll or navigate the page. */
const SCROLL_KEYS = new Set<string>([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  'Tab',
  'F1',
  'F3',
  'F5',
  'F6',
  'F7',
  'F9',
  'F10',
  'F11',
  'F12',
  'Slash',
  'Quote',
])

/** Keys the browser/OS keeps for itself and may never deliver. */
const OS_RESERVED = new Set<string>([
  'MetaLeft',
  'MetaRight',
  'PrintScreen',
  'Fn',
  'Hyper',
  'Super',
])

/**
 * Whether to preventDefault for a key pressed inside the test area.
 * Tab is only trapped inside the test area (the caller checks focus), and the
 * browser-reserved keys are never prevented (the browser would ignore it).
 */
export function shouldPreventDefault(code: string): boolean {
  if (OS_RESERVED.has(code)) return false
  return SCROLL_KEYS.has(code)
}

export function isOsReserved(code: string): boolean {
  return OS_RESERVED.has(code)
}

export type EscapeState = 'idle' | 'armed'

/**
 * Two-Esc focus escape: the first Esc arms, a second within `windowMs` leaves.
 * Returns the next state and whether the caller should move focus out.
 */
export function stepEscape(
  state: EscapeState,
  now: number,
  armedAt: number | null,
  windowMs = 1000,
): { state: EscapeState; armedAt: number | null; escaped: boolean } {
  if (state === 'idle') return { state: 'armed', armedAt: now, escaped: false }
  if (armedAt !== null && now - armedAt <= windowMs) {
    return { state: 'idle', armedAt: null, escaped: true }
  }
  return { state: 'armed', armedAt: now, escaped: false }
}
