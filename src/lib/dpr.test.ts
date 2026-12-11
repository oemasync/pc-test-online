import { describe, expect, it } from 'vitest'
import { formatDpr, normalizeDevicePixelRatio } from './dpr'

describe('normalizeDevicePixelRatio', () => {
  it('normalizes invalid ratios to 1', () => {
    expect(normalizeDevicePixelRatio(0)).toBe(1)
    expect(normalizeDevicePixelRatio(-2)).toBe(1)
    expect(normalizeDevicePixelRatio(Number.NaN)).toBe(1)
    expect(normalizeDevicePixelRatio(Number.POSITIVE_INFINITY)).toBe(1)
    expect(normalizeDevicePixelRatio(2)).toBe(2)
  })
})

describe('formatDpr', () => {
  // A phone reports 2.5999999046325684, so the raw value must never reach the
  // UI. At most two decimals, trailing zeros dropped.
  it('drops the float tail and trailing zeros', () => {
    expect(formatDpr(2.5999999046325684)).toBe('2.6x')
    expect(formatDpr(3)).toBe('3x')
    expect(formatDpr(1.5)).toBe('1.5x')
    expect(formatDpr(2.25)).toBe('2.25x')
    expect(formatDpr(2.999)).toBe('3x')
    expect(formatDpr(1.3333333)).toBe('1.33x')
  })

  it('falls back to 1x for a bad value', () => {
    expect(formatDpr(0)).toBe('1x')
    expect(formatDpr(-2)).toBe('1x')
    expect(formatDpr(Number.NaN)).toBe('1x')
    expect(formatDpr(Number.POSITIVE_INFINITY)).toBe('1x')
  })
})
