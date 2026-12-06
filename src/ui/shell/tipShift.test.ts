import { describe, expect, it } from 'vitest'
import { tipShift } from './tipShift'

describe('tipShift', () => {
  it('is zero inside the safe band', () => {
    expect(tipShift(200)).toBe('0px')
    expect(tipShift(60)).toBe('0px')
    expect(tipShift(340)).toBe('0px')
  })

  it('slides an edge node back inside, in px, clamped', () => {
    // just outside the band on the left: (60 - 59) * 1.6 = 1.6px left
    expect(tipShift(59)).toBe('-1.6px')
    // the far left is clamped to -MAX, so the tooltip cannot leave the other side
    expect(tipShift(0)).toBe('-52.0px')
    // right edge mirrors it
    expect(tipShift(341)).toBe('-1.6px')
    expect(tipShift(400)).toBe('-52.0px')
  })

  it('returns a negative shift on both edges (the tooltip slides back, never out)', () => {
    for (const x of [0, 10, 59, 341, 390, 400]) {
      expect(parseFloat(tipShift(x))).toBeLessThanOrEqual(0)
    }
    for (const x of [60, 150, 200, 250, 340]) {
      expect(tipShift(x)).toBe('0px')
    }
  })
})
