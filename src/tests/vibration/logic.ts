// Framework-free logic for the vibration module. No Vue, no src/core imports.

/** A pattern the tester can feel and confirm. */
export interface VibrationPattern {
  id: string
  /** Locale key suffix under tests.vibration.patterns. */
  labelKey: string
  /** The vibrate() argument: a single duration, or a repeat pattern. */
  pattern: number | number[]
}

/** The four patterns the module offers, in the order they are shown. */
export const PATTERNS: readonly VibrationPattern[] = [
  { id: 'short', labelKey: 'short', pattern: 120 },
  { id: 'long', labelKey: 'long', pattern: 600 },
  { id: 'heartbeat', labelKey: 'heartbeat', pattern: [80, 120, 80, 400] },
  {
    id: 'sos',
    labelKey: 'sos',
    pattern: [120, 80, 120, 80, 120, 400, 360, 80, 360, 80, 360, 400, 120, 80, 120, 80, 120],
  },
]

/** How many distinct patterns must be felt before the test can pass. */
export const REQUIRED_CONFIRMATIONS = 2

/** Feature detection, never UA sniffing: iOS Safari has no Vibration API. */
export function isVibrationSupported(
  nav: Navigator | undefined = typeof navigator === 'undefined' ? undefined : navigator,
): boolean {
  return typeof nav?.vibrate === 'function'
}

export type VibrationPhase = 'unsupported' | 'idle' | 'running' | 'done'

/** The state after the tester confirms a pattern. */
export interface VibrationState {
  phase: VibrationPhase
  /** Pattern ids the tester confirmed, in first-seen order. */
  confirmed: string[]
}

export const initialVibrationState: VibrationState = { phase: 'idle', confirmed: [] }

export type VibrationEvent =
  { type: 'unsupported' } | { type: 'play'; id: string } | { type: 'confirm'; id: string }

/**
 * The reducer. Confirming the same pattern twice counts once: the rule is
 * "at least two patterns", not "two taps".
 */
export function reduceVibration(state: VibrationState, event: VibrationEvent): VibrationState {
  switch (event.type) {
    case 'unsupported':
      return { phase: 'unsupported', confirmed: [] }
    case 'play':
      if (state.phase === 'unsupported') return state
      return { ...state, phase: 'running' }
    case 'confirm': {
      if (state.phase === 'unsupported') return state
      const confirmed = state.confirmed.includes(event.id)
        ? state.confirmed
        : [...state.confirmed, event.id]
      return {
        phase: confirmed.length >= REQUIRED_CONFIRMATIONS ? 'done' : state.phase,
        confirmed,
      }
    }
    default: {
      const _exhaustive: never = event
      throw new Error(`unhandled vibration event: ${JSON.stringify(_exhaustive)}`)
    }
  }
}

/** True once enough distinct patterns were felt. */
export function canPassVibration(state: VibrationState): boolean {
  return state.phase !== 'unsupported' && state.confirmed.length >= REQUIRED_CONFIRMATIONS
}

/** The 0..1 progress the UI shows ("2 of 4 patterns felt"). */
export function vibrationProgress(state: VibrationState): number {
  return Math.min(1, state.confirmed.length / REQUIRED_CONFIRMATIONS)
}

/** Details recorded with the result: which patterns, never a device id. */
export function vibrationDetails(state: VibrationState): Record<string, string | number | boolean> {
  return {
    supported: state.phase !== 'unsupported',
    confirmedCount: state.confirmed.length,
    confirmed: state.confirmed.join(','),
  }
}
