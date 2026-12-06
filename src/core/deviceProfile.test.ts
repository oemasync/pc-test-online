import { describe, expect, it } from 'vitest'
import {
  detectFromWindow,
  detectProfile,
  isDeviceProfile,
  readQueryProfile,
  readSignals,
  readStoredProfile,
  writeStoredProfile,
  type ProfileSignals,
} from './deviceProfile'

/* M1: real UA strings, one per branch of the rules. */
const UA = {
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  pixel:
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  samsung:
    'Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36',
  ipadDesktop:
    'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  ipadDesktopUa:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  galaxyTab:
    'Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
}

/** A desktop-ish baseline; each test overrides only what it is about. */
function signals(over: Partial<ProfileSignals> = {}): ProfileSignals {
  return {
    ua: UA.windows,
    maxTouchPoints: 0,
    coarsePointer: false,
    hoverNone: false,
    shortSide: 1080,
    ...over,
  }
}

describe('detectProfile — phone branches', () => {
  it('detects a phone from the UA-CH mobile hint', () => {
    // A desktop UA plus the UA-CH hint still wins: Chrome on Android.
    expect(detectProfile(signals({ ua: UA.windows, uaDataMobile: true }))).toBe('phone')
  })

  it('detects an iPhone from its UA', () => {
    expect(detectProfile(signals({ ua: UA.iphone, maxTouchPoints: 5, shortSide: 390 }))).toBe(
      'phone',
    )
  })

  it('detects a Pixel phone from Android + Mobile', () => {
    expect(detectProfile(signals({ ua: UA.pixel, maxTouchPoints: 5, shortSide: 412 }))).toBe(
      'phone',
    )
  })

  it('detects a Samsung Internet phone from Android + Mobile', () => {
    expect(
      detectProfile(
        signals({
          ua: UA.samsung,
          maxTouchPoints: 5,
          coarsePointer: true,
          hoverNone: true,
          shortSide: 384,
        }),
      ),
    ).toBe('phone')
  })

  it('falls back to a coarse pointer with no hover and a short side under 600', () => {
    expect(
      detectProfile(signals({ ua: '', coarsePointer: true, hoverNone: true, shortSide: 430 })),
    ).toBe('phone')
  })
})

describe('detectProfile — tablet branches', () => {
  it('detects an iPad from its UA', () => {
    expect(detectProfile(signals({ ua: UA.ipadDesktop, maxTouchPoints: 5 }))).toBe('tablet')
  })

  it('detects a Galaxy Tab from Android without "Mobile"', () => {
    expect(detectProfile(signals({ ua: UA.galaxyTab, maxTouchPoints: 5, shortSide: 800 }))).toBe(
      'tablet',
    )
  })

  it('detects iPadOS desktop mode: a Macintosh UA with more than one touch point', () => {
    expect(
      detectProfile(signals({ ua: UA.ipadDesktopUa, maxTouchPoints: 5, shortSide: 834 })),
    ).toBe('tablet')
  })

  it('falls back to a coarse pointer with no hover and a short side of 600 or more', () => {
    expect(
      detectProfile(signals({ ua: '', coarsePointer: true, hoverNone: true, shortSide: 768 })),
    ).toBe('tablet')
  })
})

describe('detectProfile — desktop branches', () => {
  it('keeps Windows Chrome on a computer', () => {
    expect(detectProfile(signals({ ua: UA.windows, shortSide: 1080 }))).toBe('desktop')
  })

  it('keeps macOS Safari on a computer', () => {
    expect(detectProfile(signals({ ua: UA.mac, shortSide: 1440 }))).toBe('desktop')
  })

  it('keeps a Windows touch laptop a desktop: fine pointer and hover', () => {
    // The trap: touch points > 0 and a big screen must not make it a tablet.
    expect(
      detectProfile(
        signals({ ua: UA.windows, maxTouchPoints: 10, coarsePointer: false, hoverNone: false }),
      ),
    ).toBe('desktop')
  })

  it('keeps a Macintosh UA with a single touch point a desktop', () => {
    expect(detectProfile(signals({ ua: UA.mac, maxTouchPoints: 1 }))).toBe('desktop')
  })

  it('keeps an unknown UA with a fine pointer a desktop', () => {
    expect(detectProfile(signals({ ua: 'SomethingElse/1.0', shortSide: 320 }))).toBe('desktop')
  })
})

describe('readSignals / detectFromWindow', () => {
  it('reads every signal off a window-shaped object', () => {
    const win = {
      navigator: { userAgent: UA.pixel, maxTouchPoints: 5, userAgentData: { mobile: true } },
      screen: { width: 412, height: 915 },
      matchMedia: (q: string) => ({ matches: q.includes('coarse') || q.includes('none') }),
    }
    expect(readSignals(win as unknown as Window)).toEqual({
      ua: UA.pixel,
      uaDataMobile: true,
      maxTouchPoints: 5,
      coarsePointer: true,
      hoverNone: true,
      shortSide: 412,
    })
    expect(detectFromWindow(win as unknown as Window)).toBe('phone')
  })

  it('survives a window with no matchMedia', () => {
    const win = {
      navigator: { userAgent: UA.windows, maxTouchPoints: 0 },
      screen: { width: 1920, height: 1080 },
    }
    const read = readSignals(win as unknown as Window)
    expect(read.coarsePointer).toBe(false)
    expect(read.hoverNone).toBe(false)
    expect(detectFromWindow(win as unknown as Window)).toBe('desktop')
  })

  it('never reports a negative short side from a zeroed screen', () => {
    const win = {
      navigator: { userAgent: '', maxTouchPoints: 0 },
      screen: { width: 0, height: 0 },
    }
    expect(readSignals(win as unknown as Window).shortSide).toBe(0)
  })
})

describe('isDeviceProfile', () => {
  it('accepts exactly the three profiles', () => {
    expect(isDeviceProfile('desktop')).toBe(true)
    expect(isDeviceProfile('phone')).toBe(true)
    expect(isDeviceProfile('tablet')).toBe(true)
  })

  it('rejects everything else', () => {
    for (const bad of ['Desktop', 'mobile', '', null, undefined, 3, {}]) {
      expect(isDeviceProfile(bad)).toBe(false)
    }
  })
})

describe('readQueryProfile — the ?device= override', () => {
  it('reads each valid value', () => {
    expect(readQueryProfile('?device=phone')).toBe('phone')
    expect(readQueryProfile('?device=tablet')).toBe('tablet')
    expect(readQueryProfile('?device=desktop')).toBe('desktop')
    expect(readQueryProfile('?device=phone&theme=dark')).toBe('phone')
  })

  it('ignores a missing or invalid value', () => {
    expect(readQueryProfile('')).toBe(null)
    expect(readQueryProfile('?theme=dark')).toBe(null)
    expect(readQueryProfile('?device=tv')).toBe(null)
    expect(readQueryProfile('?device=PHONE')).toBe(null)
  })
})

describe('the stored override', () => {
  it('round-trips a profile through a fake storage', () => {
    const map = new Map<string, string>()
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    } as unknown as Storage

    expect(readStoredProfile(storage)).toBe(null)
    writeStoredProfile('tablet', storage)
    expect(map.get('pc-test-online:device-profile')).toBe('tablet')
    expect(readStoredProfile(storage)).toBe('tablet')
    writeStoredProfile(null, storage)
    expect(readStoredProfile(storage)).toBe(null)
  })

  it('ignores a junk value rather than trusting it', () => {
    const storage = {
      getItem: () => 'banana',
      setItem: () => undefined,
      removeItem: () => undefined,
    } as unknown as Storage
    expect(readStoredProfile(storage)).toBe(null)
  })

  it('does not throw when storage is missing or throws', () => {
    expect(readStoredProfile(undefined)).toBe(null)
    // a write into a hostile storage must not throw either
    const hostileWrite = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota')
      },
      removeItem: () => undefined,
    } as unknown as Storage
    expect(() => writeStoredProfile('phone', hostileWrite)).not.toThrow()
    const hostile = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => undefined,
      removeItem: () => undefined,
    } as unknown as Storage
    expect(readStoredProfile(hostile)).toBe(null)
  })
})
