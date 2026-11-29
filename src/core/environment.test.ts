import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { detectCapability, detectCapabilities, getEnvironment, isUsable, capabilityMessageKey } from '@/core/environment'

describe('environment', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('parses chrome on windows', async () => {
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      platform: 'Win32',
      languages: ['en-US', 'en'],
      language: 'en-US',
      hardwareConcurrency: 8,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, screen: { width: 1920, height: 1080, colorDepth: 24 }, devicePixelRatio: 1 } as unknown as Window)
    vi.stubGlobal('screen', { width: 1920, height: 1080, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Chrome')
    expect(env.os.name).toBe('Windows')
    expect(env.os.version).toBe('10/11')
  })

  it('parses firefox mac', async () => {
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:121.0) Gecko/20100101 Firefox/121.0',
      platform: 'MacIntel',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, screen: { width: 1440, height: 900, colorDepth: 24 }, devicePixelRatio: 2 } as unknown as Window)
    vi.stubGlobal('screen', { width: 1440, height: 900, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Firefox')
    expect(env.os.name).toBe('macOS')
  })

  it('parses edge', async () => {
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
      platform: 'Win32',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, screen: { width: 10, height: 10, colorDepth: 24 }, devicePixelRatio: 1 } as unknown as Window)
    vi.stubGlobal('screen', { width: 10, height: 10, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Edge')
  })

  it('parses safari ios', async () => {
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      platform: 'iPhone',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 6,
      maxTouchPoints: 5,
    } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, screen: { width: 390, height: 844, colorDepth: 32 }, devicePixelRatio: 3 } as unknown as Window)
    vi.stubGlobal('screen', { width: 390, height: 844, colorDepth: 32 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Safari')
    expect(env.os.name).toBe('iOS')
  })

  it('detectCapability workers', async () => {
    const state = await detectCapability('workers')
    expect(['available', 'unsupported']).toContain(state)
  })

  it('detectCapabilities returns all', async () => {
    const all = await detectCapabilities()
    expect(Object.keys(all).length).toBe(15)
  })

  it('capabilityMessageKey mapping', () => {
    expect(capabilityMessageKey('denied')).toBe('capability.state.denied')
  })

  it('isUsable', () => {
    expect(isUsable('available')).toBe(true)
    expect(isUsable('denied')).toBe(false)
  })
})


describe('environment extra', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('parses safari mac', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15', platform: 'MacIntel', languages: ['en'], language: 'en', hardwareConcurrency: 4, maxTouchPoints: 0 } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, screen: { width: 1, height: 1, colorDepth: 24 }, devicePixelRatio: 1 } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Safari')
    expect(env.os.name).toBe('macOS')
  })

  it('parses opera', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36 OPR/106.0.0.0', platform: 'Win32', languages: ['en'], language: 'en', hardwareConcurrency: 4, maxTouchPoints: 0 } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, screen: { width: 1, height: 1, colorDepth: 24 }, devicePixelRatio: 1 } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Opera')
  })

  it('parses samsung', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115 Safari/537.36', platform: 'Linux armv8l', languages: ['en'], language: 'en', hardwareConcurrency: 4, maxTouchPoints: 0 } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, screen: { width: 1, height: 1, colorDepth: 24 }, devicePixelRatio: 1 } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Samsung Internet')
    expect(env.os.name).toBe('Android')
  })

  it('parses android chrome', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36', platform: 'Linux armv8l', languages: ['en'], language: 'en', hardwareConcurrency: 4, maxTouchPoints: 5 } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, screen: { width: 1, height: 1, colorDepth: 24 }, devicePixelRatio: 1 } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Chrome')
    expect(env.os.name).toBe('Android')
  })

  it('parses chromeos', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (X11; CrOS x86_64 15604.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36', platform: 'X11', languages: ['en'], language: 'en', hardwareConcurrency: 4, maxTouchPoints: 0 } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, screen: { width: 1, height: 1, colorDepth: 24 }, devicePixelRatio: 1 } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.os.name).toBe('ChromeOS')
  })

  it('parses linux', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0', platform: 'Linux x86_64', languages: ['en'], language: 'en', hardwareConcurrency: 4, maxTouchPoints: 0 } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, screen: { width: 1, height: 1, colorDepth: 24 }, devicePixelRatio: 1 } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.os.name).toBe('Linux')
  })

  it('parses ipad', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1', platform: 'iPad', languages: ['en'], language: 'en', hardwareConcurrency: 4, maxTouchPoints: 5 } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, screen: { width: 1, height: 1, colorDepth: 24 }, devicePixelRatio: 1 } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.os.name).toBe('iOS')
  })

  it('parses unknown', async () => {
    vi.stubGlobal('navigator', { userAgent: 'foo', platform: '', languages: [], language: '', hardwareConcurrency: undefined, maxTouchPoints: 0 } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: false, screen: undefined, devicePixelRatio: 1 } as unknown as Window)
    vi.stubGlobal('screen', undefined)
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Unknown')
    expect(env.os.name).toBe('Unknown')
  })

  it('uses userAgentData', async () => {
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 Chrome/120',
      userAgentData: {
        brands: [{ brand: 'Chromium', version: '120' }, { brand: 'Google Chrome', version: '120' }],
        mobile: false,
        platform: 'Windows',
        getHighEntropyValues: async () => ({ platformVersion: '10.0.0', fullVersionList: [{ brand: 'Google Chrome', version: '120.0.1' }] }),
      },
      platform: 'Win32',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, screen: { width: 1, height: 1, colorDepth: 24 }, devicePixelRatio: 1 } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Chrome')
    expect(env.os.name).toBe('Windows')
    expect(env.mobile).toBe(false)
  })

  it('uaData failure falls back', async () => {
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
      userAgentData: {
        brands: [],
        mobile: false,
        platform: 'Windows',
        getHighEntropyValues: async () => { throw new Error('no') },
      },
      platform: 'Win32',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, screen: { width: 1, height: 1, colorDepth: 24 }, devicePixelRatio: 1 } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Chrome')
  })

  it('detectCapability branches', async () => {
    // touch available/not-detected/unsupported
    vi.stubGlobal('navigator', { maxTouchPoints: 0 } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, ontouchstart: true } as unknown as Window)
    expect(await detectCapability('touch')).toBe('not-detected')

    // fullscreen false
    vi.stubGlobal('document', { fullscreenEnabled: false } as unknown as Document)
    expect(await detectCapability('fullscreen')).toBe('unsupported')

    // vibration
    vi.stubGlobal('navigator', { vibrate: () => {} } as unknown as Navigator)
    expect(await detectCapability('vibration')).toBe('available')

    // wakeLock insecure
    vi.stubGlobal('navigator', { wakeLock: {} } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: false } as unknown as Window)
    expect(await detectCapability('wakeLock')).toBe('insecure-context')

    // generic sensors
    vi.stubGlobal('window', { isSecureContext: true, Accelerometer: function(){} } as unknown as Window)
    expect(await detectCapability('genericSensors')).toBe('available')

    // motion sensors
    // (branch covered by type check)

    // battery
    vi.stubGlobal('navigator', { getBattery: async () => ({}) } as unknown as Navigator)
    expect(await detectCapability('battery')).toBe('available')

    // gamepad not-detected
    vi.stubGlobal('navigator', { getGamepads: () => [null] } as unknown as Navigator)
    expect(await detectCapability('gamepad')).toBe('not-detected')

    // workers
    vi.stubGlobal('Worker', function(){})
    expect(await detectCapability('workers')).toBe('available')

    // outputSelection
    vi.stubGlobal('HTMLMediaElement', { prototype: { setSinkId: () => {} } })
    expect(await detectCapability('outputSelection')).toBe('available')

    // audioOutput
    vi.stubGlobal('AudioContext', function(){})
    expect(await detectCapability('audioOutput')).toBe('available')

    // webgl
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({}) }), fullscreenEnabled: true } as unknown as Document)
    expect(await detectCapability('webgl')).toBe('available')
  })

  it('camera denied and not-detected', async () => {
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia: () => {}, enumerateDevices: async () => [] },
      permissions: { query: async () => ({ state: 'granted' }) },
    } as unknown as Navigator)
    expect(await detectCapability('camera')).toBe('not-detected')

    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia: () => {}, enumerateDevices: async () => [{ kind: 'videoinput' }] },
      permissions: { query: async () => ({ state: 'denied' }) },
    } as unknown as Navigator)
    expect(await detectCapability('camera')).toBe('denied')

    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia: () => {}, enumerateDevices: async () => [{ kind: 'videoinput' }] },
      permissions: { query: async () => ({ state: 'prompt' }) },
    } as unknown as Navigator)
    expect(await detectCapability('camera')).toBe('needs-permission')

    vi.stubGlobal('window', { isSecureContext: false } as unknown as Window)
    expect(await detectCapability('camera')).toBe('insecure-context')

    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    vi.stubGlobal('navigator', { mediaDevices: {} } as unknown as Navigator)
    expect(await detectCapability('microphone')).toBe('unsupported')
  })
})
