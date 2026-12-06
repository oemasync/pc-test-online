// Framework-free logic for the location module. No Vue, no src/core imports.
//
// Privacy: the coordinates are shown on screen while the test runs and are
// never written to the result. The recorded details keep accuracy, time to
// first fix and whether high accuracy was achieved, nothing that identifies a
// place.

/**
 * Feature detection, never user-agent sniffing: a phone browser that hides the
 * API (or a test that removes it) must land on the unsupported card.
 */
export function isLocationSupported(nav: Navigator | undefined = undefined): boolean {
  const g = (nav ?? (typeof navigator === 'undefined' ? undefined : navigator))?.geolocation
  return typeof g?.watchPosition === 'function'
}

/** The pass rule: a fix at or under this accuracy, within the deadline. */
export const ACCURACY_TARGET_M = 100
export const FIX_DEADLINE_MS = 60_000
/**
 * After the first fix at or under the target the watch stays live this long, so
 * the tester sees the accuracy circle and the speed/heading settle, then it is
 * cleared.
 */
export const LIVE_VIEW_MS = 20_000

export interface Fix {
  latitude: number
  longitude: number
  /** Accuracy in metres (68% confidence radius). */
  accuracy: number
  altitude: number | null
  speed: number | null
  heading: number | null
  timestamp: number
}

export type LocationPhase =
  'unsupported' | 'idle' | 'locating' | 'denied' | 'unavailable' | 'timeout' | 'done'

export interface LocationState {
  phase: LocationPhase
  /** The live fix, kept only in memory for the on-screen readout. */
  fix: Fix | null
  /** When the first fix arrived, for the "time to first fix" detail. */
  firstFixMs: number | null
  /** Whether any fix met the accuracy target. */
  highAccuracy: boolean
  /** Started-at stamp, so the deadline is measured from the tap. */
  startedAt: number | null
}

export const initialLocationState: LocationState = {
  phase: 'idle',
  fix: null,
  firstFixMs: null,
  highAccuracy: false,
  startedAt: null,
}

export type LocationEvent =
  | { type: 'unsupported' }
  | { type: 'start'; now: number }
  | { type: 'fix'; fix: Fix; now: number }
  | { type: 'denied' }
  | { type: 'unavailable' }
  | { type: 'timeout' }
  | { type: 'reset' }

export function reduceLocation(state: LocationState, event: LocationEvent): LocationState {
  // Once unsupported, only reset can move the module out of that phase.
  if (state.phase === 'unsupported' && event.type !== 'reset') return state
  switch (event.type) {
    case 'unsupported':
      return { ...initialLocationState, phase: 'unsupported' }
    case 'start':
      return { ...initialLocationState, phase: 'locating', startedAt: event.now }
    case 'fix': {
      if (state.phase === 'unsupported') return state
      const elapsed = state.startedAt === null ? 0 : event.now - state.startedAt
      const firstFixMs = state.firstFixMs ?? elapsed
      const highAccuracy = state.highAccuracy || event.fix.accuracy <= ACCURACY_TARGET_M
      const done = highAccuracy && elapsed <= FIX_DEADLINE_MS
      // A good fix that only arrived after the deadline is a timeout, not a pass.
      const phase: LocationPhase = done
        ? 'done'
        : elapsed > FIX_DEADLINE_MS
          ? 'timeout'
          : 'locating'
      return {
        phase,
        fix: event.fix,
        firstFixMs,
        highAccuracy,
        startedAt: state.startedAt,
      }
    }
    case 'denied':
      return { ...state, phase: 'denied', fix: null }
    case 'unavailable':
      return { ...state, phase: 'unavailable', fix: null }
    case 'timeout':
      return { ...state, phase: 'timeout' }
    case 'reset':
      return initialLocationState
    default: {
      const _exhaustive: never = event
      throw new Error(`unhandled location event: ${JSON.stringify(_exhaustive)}`)
    }
  }
}

/** The pass rule, as a pure question over the state. */
export function canPassLocation(state: LocationState): boolean {
  return state.phase === 'done' && state.highAccuracy && state.firstFixMs !== null
}

/**
 * Round for display only: 3 decimals is roughly 110 m, coarser than the
 * accuracy target, so the screen never shows more precision than the fix has.
 */
export function roundCoordinate(value: number, digits = 3): number {
  if (!Number.isFinite(value)) return 0
  const f = 10 ** digits
  return Math.round(value * f) / f
}

/** The on-screen pair, already rounded. Never persisted. */
export function displayCoordinates(fix: Fix | null): { lat: number; lon: number } | null {
  if (!fix) return null
  return { lat: roundCoordinate(fix.latitude), lon: roundCoordinate(fix.longitude) }
}

/** Metres, for the readout and the metric. */
export function formatAccuracy(accuracy: number | null, locale = 'en'): string {
  if (accuracy === null || !Number.isFinite(accuracy)) return '—'
  const n = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(accuracy)
  return `${n} m`
}

/** The "still looking" line: how long the fix has been hunted, of the deadline. */
export function searchingText(elapsedMs: number, locale = 'en'): string {
  const s = Math.max(0, Math.round(elapsedMs / 1000))
  const total = FIX_DEADLINE_MS / 1000
  // A formatted string, not a hard-coded English one: the component asks for it
  // with its own locale key, so the separator follows the language.
  const sep = locale.startsWith('es') ? ' de ' : ' / '
  return `${s}s${sep}${total}s`
}

/** Seconds to first fix, one decimal below 10 s. */
export function formatFirstFix(ms: number | null, locale = 'en'): string {
  if (ms === null) return '—'
  const s = ms / 1000
  const digits = s < 10 ? 1 : 0
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(s)} s`
}

/** 0..1 progress across the deadline, for the "still looking" bar. */
export function locationProgress(state: LocationState, now: number): number {
  if (state.startedAt === null) return 0
  if (state.phase === 'done') return 1
  return Math.min(1, Math.max(0, (now - state.startedAt) / FIX_DEADLINE_MS))
}

/**
 * The accuracy circle's radius in px for the live view: the real accuracy in
 * metres, clamped so a 5 km first fix still fits the box.
 */
export function accuracyCircleRadius(accuracy: number | null, maxPx = 120): number {
  if (accuracy === null || !Number.isFinite(accuracy) || accuracy <= 0) return maxPx
  return Math.min(maxPx, Math.max(6, Math.round(accuracy / 4)))
}

/**
 * The details recorded with the result. Deliberately no latitude, longitude,
 * altitude or heading: those are the identifying parts.
 */
export function locationDetails(state: LocationState): Record<string, string | number | boolean> {
  return {
    supported: state.phase !== 'unsupported',
    accuracyMetres: state.fix ? Math.round(state.fix.accuracy) : -1,
    firstFixMs: state.firstFixMs === null ? -1 : Math.round(state.firstFixMs),
    highAccuracy: state.highAccuracy,
  }
}
