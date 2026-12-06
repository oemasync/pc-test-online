// Framework-free logic for the NFC module. No Vue, no src/core imports.
//
// Web NFC is Android Chrome only. Everywhere else the module is a plain
// "unavailable" card, never an error.

/** A tag read, reduced to what the result is allowed to keep. */
export interface TagRead {
  /** Full serial, kept in memory for the screen only. */
  serial: string
  /** The NDEF record types on the tag, e.g. ['text', 'url']. */
  recordTypes: string
  /** How many records were on the tag. */
  recordCount: number
  at: number
}

export type NfcPhase = 'unsupported' | 'idle' | 'scanning' | 'read' | 'error'

export interface NfcState {
  phase: NfcPhase
  tag: TagRead | null
  /** How many reads succeeded (drives the count metric). */
  reads: number
  error: string | null
}

export const initialNfcState: NfcState = {
  phase: 'idle',
  tag: null,
  reads: 0,
  error: null,
}

export type NfcEvent =
  | { type: 'unsupported' }
  | { type: 'scan' }
  | { type: 'read'; serial: string; recordTypes: string[]; recordCount: number; at: number }
  | { type: 'error'; message: string }
  | { type: 'reset' }

export function reduceNfc(state: NfcState, event: NfcEvent): NfcState {
  // Once unsupported, only reset moves the module out of that phase.
  if (state.phase === 'unsupported' && event.type !== 'reset') return state
  switch (event.type) {
    case 'unsupported':
      return { ...initialNfcState, phase: 'unsupported' }
    case 'scan':
      return { ...state, phase: 'scanning', error: null }
    case 'read':
      return {
        phase: 'read',
        tag: {
          serial: event.serial,
          recordTypes: event.recordTypes.join(','),
          recordCount: event.recordCount,
          at: event.at,
        },
        reads: state.reads + 1,
        error: null,
      }
    case 'error':
      return { ...state, phase: 'error', error: event.message }
    case 'reset':
      return initialNfcState
    default: {
      const _exhaustive: never = event
      throw new Error(`unhandled nfc event: ${JSON.stringify(_exhaustive)}`)
    }
  }
}

/**
 * Feature detection, never user-agent sniffing: NDEFReader exists on Android
 * Chrome and nowhere else we care about.
 */
export function isNfcSupported(win: Window | undefined = undefined): boolean {
  const w = win ?? (typeof window === 'undefined' ? undefined : window)
  return typeof (w as { NDEFReader?: unknown } | undefined)?.NDEFReader === 'function'
}

/**
 * One successful read is enough to pass, and a later "Scan again" or read error
 * must not revoke it: the count is what counts.
 */
export function canPassNfc(state: NfcState): boolean {
  return state.reads >= 1
}

/**
 * The serial, truncated for display and storage: last 4 hex characters only.
 * A full tag serial identifies the physical card, so it never leaves memory.
 */
export function truncateSerial(serial: string, keep = 4): string {
  const hex = serial.replace(/[^0-9a-f]/gi, '').toUpperCase()
  if (hex.length === 0) return '????'
  return hex.slice(-keep).padStart(keep, '0')
}

/**
 * The message for a failed scan. The DOMException name is what distinguishes
 * "blocked by the browser" from "the tag did not read", and the two need
 * different advice.
 */
export function nfcErrorMessage(name: string | undefined): string {
  switch (name) {
    case 'NotAllowedError':
      return 'permission'
    case 'NotReadableError':
    case 'NotSupportedError':
      return 'hardware'
    default:
      return 'read'
  }
}

/** Record types as a comma list, for the readout and the details. */
export function formatRecordTypes(types: string): string {
  return types.length > 0 ? types : '—'
}

/** The details recorded with the result. No serial, no tag contents. */
export function nfcDetails(state: NfcState): Record<string, string | number | boolean> {
  return {
    supported: state.phase !== 'unsupported',
    reads: state.reads,
    recordTypes: state.tag ? state.tag.recordTypes : '',
    recordCount: state.tag ? state.tag.recordCount : 0,
    serialTail: state.tag ? truncateSerial(state.tag.serial) : '',
  }
}
