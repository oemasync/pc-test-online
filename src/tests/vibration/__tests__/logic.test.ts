import { describe, expect, it } from 'vitest'
import {
  PATTERNS,
  REQUIRED_CONFIRMATIONS,
  canPassVibration,
  initialVibrationState,
  isVibrationSupported,
  reduceVibration,
  vibrationDetails,
  vibrationProgress,
} from '../logic'

describe('vibration logic', () => {
  it('offers four distinct patterns', () => {
    expect(PATTERNS).toHaveLength(4)
    expect(new Set(PATTERNS.map((p) => p.id)).size).toBe(4)
    for (const p of PATTERNS) {
      expect(typeof p.pattern === 'number' || Array.isArray(p.pattern)).toBe(true)
    }
  })

  it('detects support by feature, not by user agent', () => {
    expect(isVibrationSupported({ vibrate: () => true } as unknown as Navigator)).toBe(true)
    expect(isVibrationSupported({} as Navigator)).toBe(false)
    expect(isVibrationSupported(undefined)).toBe(false)
  })

  it('starts idle and passes only after two distinct confirmations', () => {
    let state = initialVibrationState
    expect(canPassVibration(state)).toBe(false)

    state = reduceVibration(state, { type: 'confirm', id: 'short' })
    expect(state.confirmed).toEqual(['short'])
    expect(canPassVibration(state)).toBe(false)

    state = reduceVibration(state, { type: 'confirm', id: 'long' })
    expect(state.confirmed).toEqual(['short', 'long'])
    expect(state.phase).toBe('done')
    expect(canPassVibration(state)).toBe(true)
    expect(REQUIRED_CONFIRMATIONS).toBe(2)
  })

  it('counts a repeated pattern once', () => {
    let state = reduceVibration(initialVibrationState, { type: 'confirm', id: 'short' })
    state = reduceVibration(state, { type: 'confirm', id: 'short' })
    expect(state.confirmed).toEqual(['short'])
    expect(canPassVibration(state)).toBe(false)
  })

  it('marks the phase running when a pattern plays', () => {
    const state = reduceVibration(initialVibrationState, { type: 'play', id: 'sos' })
    expect(state.phase).toBe('running')
    expect(state.confirmed).toEqual([])
  })

  it('refuses every event while unsupported', () => {
    const unsupported = reduceVibration(initialVibrationState, { type: 'unsupported' })
    expect(unsupported.phase).toBe('unsupported')
    expect(reduceVibration(unsupported, { type: 'play', id: 'short' })).toBe(unsupported)
    expect(reduceVibration(unsupported, { type: 'confirm', id: 'short' })).toBe(unsupported)
    expect(canPassVibration(unsupported)).toBe(false)
  })

  it('reports progress as a 0..1 fraction', () => {
    expect(vibrationProgress(initialVibrationState)).toBe(0)
    expect(
      vibrationProgress(reduceVibration(initialVibrationState, { type: 'confirm', id: 'a' })),
    ).toBe(0.5)
    expect(
      vibrationProgress(
        reduceVibration(reduceVibration(initialVibrationState, { type: 'confirm', id: 'a' }), {
          type: 'confirm',
          id: 'b',
        }),
      ),
    ).toBe(1)
  })

  it('records the confirmed ids in the details, never a device id', () => {
    const state = reduceVibration(
      reduceVibration(initialVibrationState, { type: 'confirm', id: 'short' }),
      {
        type: 'confirm',
        id: 'sos',
      },
    )
    const details = vibrationDetails(state)
    expect(details).toEqual({ supported: true, confirmedCount: 2, confirmed: 'short,sos' })
    expect(JSON.stringify(details)).not.toMatch(/model|serial|device/i)
  })

  it('throws on an unknown event', () => {
    expect(() =>
      reduceVibration(initialVibrationState, { type: 'nope' } as unknown as {
        type: 'play'
        id: string
      }),
    ).toThrow(/unhandled vibration event/)
  })
})
