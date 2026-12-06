import { describe, expect, it } from 'vitest'
import { detectProfile } from './deviceProfile'
import type { ProfileSignals } from './deviceProfile'

/** A desktop baseline; each test overrides only what it is about. */
function signals(over: Partial<ProfileSignals> = {}): ProfileSignals {
  return {
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
    uaDataMobile: false,
    maxTouchPoints: 0,
    coarsePointer: false,
    hoverNone: false,
    shortSide: 1080,
    ...over,
  }
}

describe('detectProfile (M1)', () => {
  it('detects an iPhone from its UA', () => {
    const ua =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    expect(detectProfile(signals({ ua, maxTouchPoints: 5, coarsePointer: true, hoverNone: true, shortSide: 390 }))).toBe('phone')
  })

  it('detects an iPod touch as a phone', () => {
    const ua =
      'Mozilla/5.0 (iPod touch; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1'
    expect(detectProfile(signals({ ua, maxTouchPoints: 5, coarsePointer: true, hoverNone: true, shortSide: 320 }))).toBe('phone')
  })

  it('detects a Pixel phone from UA-CH mobile', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36'
    expect(detectProfile(signals({ ua, uaDataMobile: true, maxTouchPoints: 5, coarsePointer: true, hoverNone: true, shortSide: 412 }))).toBe('phone')
  })

  it('detects a Pixel phone from "Android … Mobile" without UA-CH', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36'
    expect(detectProfile(signals({ ua, uaDataMobile: undefined, maxTouchPoints: 5, coarsePointer: true, hoverNone: true, shortSide: 412 }))).toBe('phone')
  })

  it('detects Samsung Internet on a phone as a phone', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0 Mobile Safari/537.36'
    expect(detectProfile(signals({ ua, maxTouchPoints: 5, coarsePointer: true, hoverNone: true, shortSide: 360 }))).toBe('phone')
  })

  it('detects an iPad in desktop mode (Macintosh UA + touch) as a tablet', () => {
    const ua =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'
    expect(detectProfile(signals({ ua, maxTouchPoints: 5, coarsePointer: true, hoverNone: true, shortSide: 834 }))).toBe('tablet')
  })

  it('detects an iPad reporting its iPad UA as a tablet', () => {
    const ua =
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    expect(detectProfile(signals({ ua, maxTouchPoints: 5, coarsePointer: true, hoverNone: true, shortSide: 834 }))).toBe('tablet')
  })

  it('detects a Galaxy Tab (Android without "Mobile") as a tablet', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
    expect(detectProfile(signals({ ua, maxTouchPoints: 5, coarsePointer: true, hoverNone: true, shortSide: 800 }))).toBe('tablet')
  })

  it('keeps Windows Chrome on desktop', () => {
    expect(detectProfile(signals())).toBe('desktop')
  })

  it('keeps macOS Safari on desktop', () => {
    const ua =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'
    expect(detectProfile(signals({ ua, maxTouchPoints: 0 }))).toBe('desktop')
  })

  it('keeps a Windows touch laptop on desktop (fine pointer + hover)', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
    expect(
      detectProfile(signals({ ua, maxTouchPoints: 10, coarsePointer: false, hoverNone: false, shortSide: 1080 })),
    ).toBe('desktop')
  })

  it('falls back to a coarse, hoverless pointer: small is phone, large is tablet', () => {
    const base = { ua: 'Some UA without a hint', maxTouchPoints: 1, coarsePointer: true, hoverNone: true }
    expect(detectProfile(signals({ ...base, shortSide: 390 }))).toBe('phone')
    expect(detectProfile(signals({ ...base, shortSide: 599 }))).toBe('phone')
    expect(detectProfile(signals({ ...base, shortSide: 600 }))).toBe('tablet')
    expect(detectProfile(signals({ ...base, shortSide: 1024 }))).toBe('tablet')
  })

  it('lets UA-CH mobile win over a desktop-looking UA', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
    expect(detectProfile(signals({ ua, uaDataMobile: true, shortSide: 1080 }))).toBe('phone')
  })
})