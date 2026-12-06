import { describe, expect, it } from 'vitest'
import {
  PATTERNS,
  REQUIRED_CONFIRMATIONS,
  canPassVibration,
  initialVibrationState,
  isVibrationSupported,
  reduceVibration,
  vibrationDetails,
  wasPlayed,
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

    state = reduceVibration(state, { type: 'play', id: 'short', ok: true })
    state = reduceVibration(state, { type: 'confirm', id: 'short' })
    expect(state.confirmed).toEqual(['short'])
    expect(canPassVibration(state)).toBe(false)

    state = reduceVibration(state, { type: 'play', id: 'long', ok: true })
    state = reduceVibration(state, { type: 'confirm', id: 'long' })
    expect(state.confirmed).toEqual(['short', 'long'])
    expect(state.phase).toBe('done')
    expect(canPassVibration(state)).toBe(true)
    expect(REQUIRED_CONFIRMATIONS).toBe(2)
  })

  it('counts a repeated pattern once', () => {
    let state = reduceVibration(initialVibrationState, { type: 'play', id: 'short', ok: true })
    state = reduceVibration(state, { type: 'confirm', id: 'short' })
    state = reduceVibration(state, { type: 'confirm', id: 'short' })
    expect(state.confirmed).toEqual(['short'])
    expect(canPassVibration(state)).toBe(false)
  })

  it('ignores a confirmation for a pattern that was never played', () => {
    const state = reduceVibration(initialVibrationState, { type: 'confirm', id: 'short' })
    expect(state.confirmed).toEqual([])
    expect(state.played).toEqual([])
    expect(canPassVibration(state)).toBe(false)
    expect(wasPlayed(state, 'short')).toBe(false)
  })

  it('ignores a pattern the browser refused to play', () => {
    let state = reduceVibration(initialVibrationState, { type: 'play', id: 'sos', ok: false })
    expect(state.played).toEqual([])
    state = reduceVibration(state, { type: 'confirm', id: 'sos' })
    expect(state.confirmed).toEqual([])
    expect(canPassVibration(state)).toBe(false)
  })

  it('records what was played and marks the phase running', () => {
    const state = reduceVibration(initialVibrationState, { type: 'play', id: 'sos', ok: true })
    expect(state.phase).toBe('running')
    expect(state.played).toEqual(['sos'])
    expect(wasPlayed(state, 'sos')).toBe(true)
    expect(state.confirmed).toEqual([])
  })

  it('refuses every event while unsupported', () => {
    const unsupported = reduceVibration(initialVibrationState, { type: 'unsupported' })
    expect(unsupported.phase).toBe('unsupported')
    expect(reduceVibration(unsupported, { type: 'play', id: 'short', ok: true })).toBe(unsupported)
    expect(reduceVibration(unsupported, { type: 'confirm', id: 'short' })).toBe(unsupported)
    expect(canPassVibration(unsupported)).toBe(false)
  })

  it('reports progress as a 0..1 fraction', () => {
    expect(vibrationProgress(initialVibrationState)).toBe(0)
    const one = reduceVibration(
      reduceVibration(initialVibrationState, { type: 'play', id: 'a', ok: true }),
      { type: 'confirm', id: 'a' },
    )
    expect(vibrationProgress(one)).toBe(0.5)
    const two = reduceVibration(reduceVibration(one, { type: 'play', id: 'b', ok: true }), {
      type: 'confirm',
      id: 'b',
    })
    expect(vibrationProgress(two)).toBe(1)
  })

  it('records the confirmed ids in the details, never a device id', () => {
    let state = reduceVibration(initialVibrationState, { type: 'play', id: 'short', ok: true })
    state = reduceVibration(state, { type: 'confirm', id: 'short' })
    state = reduceVibration(state, { type: 'play', id: 'sos', ok: true })
    state = reduceVibration(state, { type: 'confirm', id: 'sos' })
    const details = vibrationDetails(state)
    expect(details).toEqual({
      supported: true,
      playedCount: 2,
      confirmedCount: 2,
      confirmed: 'short,sos',
    })
    expect(JSON.stringify(details)).not.toMatch(/model|serial|device/i)
  })

  it('throws on an unknown event', () => {
    expect(() =>
      reduceVibration(initialVibrationState, { type: 'nope' } as unknown as {
        type: 'play'
        id: string
        ok: boolean
      }),
    ).toThrow(/unhandled vibration event/)
  })
})
