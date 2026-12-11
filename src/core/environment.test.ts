import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  detectCapability,
  detectCapabilities,
  formatDpr,
  getEnvironment,
  isUsable,
  capabilityMessageKey,
} from '@/core/environment'

describe('environment', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('parses chrome on windows', async () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      platform: 'Win32',
      languages: ['en-US', 'en'],
      language: 'en-US',
      hardwareConcurrency: 8,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1920, height: 1080, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1920, height: 1080, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Chrome')
    expect(env.os.name).toBe('Windows')
    expect(env.os.version).toBe('10/11')
  })

  it('parses firefox mac', async () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:121.0) Gecko/20100101 Firefox/121.0',
      platform: 'MacIntel',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1440, height: 900, colorDepth: 24 },
      devicePixelRatio: 2,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1440, height: 900, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Firefox')
    expect(env.os.name).toBe('macOS')
  })

  it('parses edge', async () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
      platform: 'Win32',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 10, height: 10, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 10, height: 10, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Edge')
  })

  it('parses safari ios', async () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      platform: 'iPhone',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 6,
      maxTouchPoints: 5,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 390, height: 844, colorDepth: 32 },
      devicePixelRatio: 3,
    } as unknown as Window)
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
    // 15 + the two M2-NEWMODS phone/tablet capabilities.
    expect(Object.keys(all).length).toBe(17)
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

  it('parses safari fallback', async () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Safari/605.1.15',
      platform: 'MacIntel',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Safari')
  })

  it('uaData macos/android/ios/chromeos', async () => {
    for (const [platform, osName] of [
      ['macOS', 'macOS'],
      ['Android', 'Android'],
      ['iOS', 'iOS'],
      ['Chrome OS', 'ChromeOS'],
    ] as const) {
      vi.stubGlobal('navigator', {
        userAgent: 'Mozilla/5.0 Chrome/120',
        userAgentData: {
          brands: [{ brand: 'Google Chrome', version: '120' }],
          mobile: false,
          platform,
          getHighEntropyValues: async () => ({
            platformVersion: '1.0',
            fullVersionList: [{ brand: 'Google Chrome', version: '120' }],
          }),
        },
        platform,
        languages: ['en'],
        language: 'en',
        hardwareConcurrency: 4,
        maxTouchPoints: 0,
      } as unknown as Navigator)
      vi.stubGlobal('window', {
        isSecureContext: true,
        screen: { width: 1, height: 1, colorDepth: 24 },
        devicePixelRatio: 1,
      } as unknown as Window)
      vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
      const env = await getEnvironment()
      expect(env.os.name).toBe(osName)
    }
  })

  it('detectCapability more branches', async () => {
    // window undefined
    vi.stubGlobal('window', undefined)
    expect(await detectCapability('workers')).toBe('unsupported')

    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    // motion sensors unsupported
    expect(await detectCapability('motionSensors')).toBe('unsupported')
    // generic sensors unsupported
    expect(await detectCapability('genericSensors')).toBe('unsupported')
    // touch unsupported
    vi.stubGlobal('navigator', { maxTouchPoints: 0 } as unknown as Navigator)
    const w = { isSecureContext: true } as unknown as Window
    vi.stubGlobal('window', w)
    // ensure PointerEvent undefined
    delete (globalThis as { PointerEvent?: unknown }).PointerEvent
    expect(await detectCapability('touch')).toBe('unsupported')
    // fullscreen true
    vi.stubGlobal('document', { fullscreenEnabled: true } as unknown as Document)
    expect(await detectCapability('fullscreen')).toBe('available')
    // webgl catch
    vi.stubGlobal('document', {
      createElement: () => {
        throw new Error('x')
      },
      fullscreenEnabled: true,
    } as unknown as Document)
    expect(await detectCapability('webgl')).toBe('unsupported')
    // gamepad available
    vi.stubGlobal('navigator', { getGamepads: () => [{ id: 'pad' }] } as unknown as Navigator)
    expect(await detectCapability('gamepad')).toBe('available')
    // camera granted with device
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: () => {},
        enumerateDevices: async () => [{ kind: 'videoinput' }],
      },
      permissions: { query: async () => ({ state: 'granted' }) },
    } as unknown as Navigator)
    expect(await detectCapability('camera')).toBe('available')
    // battery unsupported
    vi.stubGlobal('navigator', {} as unknown as Navigator)
    expect(await detectCapability('battery')).toBe('unsupported')
    // workers unsupported
    vi.stubGlobal('Worker', undefined)
    expect(await detectCapability('workers')).toBe('unsupported')
  })
})

describe('env more 2', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('uaData windows', async () => {
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 Chrome/120',
      userAgentData: {
        brands: [{ brand: 'Google Chrome', version: '120' }],
        mobile: true,
        platform: 'Windows',
        getHighEntropyValues: async () => ({
          platformVersion: '10.0.0',
          fullVersionList: [{ brand: 'Google Chrome', version: '120' }],
        }),
      },
      platform: 'Win32',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.mobile).toBe(true)
    expect(env.os.name).toBe('Windows')
  })

  it('detect window undefined', async () => {
    vi.stubGlobal('window', undefined)
    expect(await detectCapability('workers')).toBe('unsupported')
  })

  it('detect camera granted', async () => {
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: () => {},
        enumerateDevices: async () => [{ kind: 'videoinput' }],
      },
      permissions: { query: async () => ({ state: 'granted' }) },
    } as unknown as Navigator)
    expect(await detectCapability('camera')).toBe('available')
  })

  it('detect motion unsupported', async () => {
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    expect(await detectCapability('motionSensors')).toBe('unsupported')
  })

  it('detect generic insecure', async () => {
    vi.stubGlobal('window', {
      isSecureContext: false,
      Accelerometer: function () {},
    } as unknown as Window)
    expect(await detectCapability('genericSensors')).toBe('insecure-context')
  })

  it('detect touch unsupported', async () => {
    vi.stubGlobal('navigator', { maxTouchPoints: 0 } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    expect(await detectCapability('touch')).toBe('unsupported')
  })

  it('detect fullscreen available', async () => {
    vi.stubGlobal('document', { fullscreenEnabled: true } as unknown as Document)
    expect(await detectCapability('fullscreen')).toBe('available')
  })

  it('detect webgl available', async () => {
    vi.stubGlobal('document', {
      createElement: () => ({ getContext: () => ({}) }),
    } as unknown as Document)
    expect(await detectCapability('webgl')).toBe('available')
  })

  it('detect vibration available', async () => {
    vi.stubGlobal('navigator', { vibrate: () => {} } as unknown as Navigator)
    expect(await detectCapability('vibration')).toBe('available')
  })

  it('detect wakeLock available', async () => {
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    vi.stubGlobal('navigator', { wakeLock: {} } as unknown as Navigator)
    expect(await detectCapability('wakeLock')).toBe('available')
  })

  it('detect outputSelection available', async () => {
    vi.stubGlobal('HTMLMediaElement', { prototype: { setSinkId: () => {} } })
    expect(await detectCapability('outputSelection')).toBe('available')
  })

  it('detect audioOutput available', async () => {
    vi.stubGlobal('AudioContext', function () {})
    expect(await detectCapability('audioOutput')).toBe('available')
  })

  it('detect battery available', async () => {
    vi.stubGlobal('navigator', { getBattery: async () => ({}) } as unknown as Navigator)
    expect(await detectCapability('battery')).toBe('available')
  })

  it('detect gamepad not-detected', async () => {
    vi.stubGlobal('navigator', { getGamepads: () => [null] } as unknown as Navigator)
    expect(await detectCapability('gamepad')).toBe('not-detected')
  })

  it('detect workers available', async () => {
    vi.stubGlobal('Worker', function () {})
    expect(await detectCapability('workers')).toBe('available')
  })
})

describe('env branches 3', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('ipad', async () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      platform: 'iPad',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 5,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.os.name).toBe('iOS')
  })

  it('cros', async () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (X11; CrOS x86_64 15604.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
      platform: 'X11',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.os.name).toBe('ChromeOS')
  })

  it('uaData no chosen', async () => {
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 Chrome/120',
      userAgentData: {
        brands: [],
        mobile: false,
        platform: 'Windows',
        getHighEntropyValues: async () => ({ platformVersion: '1.0', fullVersionList: [] }),
      },
      platform: 'Win32',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Chrome')
  })

  it('uaData no platformVersion', async () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
      userAgentData: {
        brands: [{ brand: 'Google Chrome', version: '120' }],
        mobile: false,
        platform: 'Windows',
        getHighEntropyValues: async () => ({
          fullVersionList: [{ brand: 'Google Chrome', version: '120' }],
        }),
      },
      platform: 'Win32',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.os.name).toBe('Windows')
  })

  it('camera no mediaDevices', async () => {
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    vi.stubGlobal('navigator', {} as unknown as Navigator)
    expect(await detectCapability('camera')).toBe('unsupported')
  })

  it('camera denied', async () => {
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia: () => {}, enumerateDevices: async () => [] },
      permissions: { query: async () => ({ state: 'denied' }) },
    } as unknown as Navigator)
    expect(await detectCapability('camera')).toBe('denied')
  })

  it('camera granted no device', async () => {
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia: () => {}, enumerateDevices: async () => [] },
      permissions: { query: async () => ({ state: 'granted' }) },
    } as unknown as Navigator)
    expect(await detectCapability('camera')).toBe('not-detected')
  })

  it('generic sensors insecure', async () => {
    vi.stubGlobal('window', {
      isSecureContext: false,
      Accelerometer: function () {},
    } as unknown as Window)
    expect(await detectCapability('genericSensors')).toBe('insecure-context')
  })

  it('env branches 4', async () => {
    // motion sensors needs permission
    const w = window as unknown as Record<string, unknown>
    w.DeviceMotionEvent = { requestPermission: () => {} }
    expect(await detectCapability('motionSensors')).toBe('needs-permission')

    // motion sensors available
    w.DeviceMotionEvent = function () {}
    expect(await detectCapability('motionSensors')).toBe('available')

    // generic sensors unsupported
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    expect(await detectCapability('genericSensors')).toBe('unsupported')

    // touch not-detected
    vi.stubGlobal('navigator', { maxTouchPoints: 0 } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true, ontouchstart: null } as unknown as Window)
    expect(await detectCapability('touch')).toBe('not-detected')

    // touch unsupported
    vi.stubGlobal('navigator', { maxTouchPoints: 0 } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    // remove PointerEvent
    vi.stubGlobal('PointerEvent', undefined)
    expect(await detectCapability('touch')).toBe('unsupported')

    // wakeLock insecure
    vi.stubGlobal('window', { isSecureContext: false } as unknown as Window)
    vi.stubGlobal('navigator', { wakeLock: {} } as unknown as Navigator)
    expect(await detectCapability('wakeLock')).toBe('insecure-context')

    // webgl unsupported (no canvas getContext)
    vi.stubGlobal('document', {
      createElement: () => ({ getContext: () => null }),
    } as unknown as Document)
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    expect(await detectCapability('webgl')).toBe('unsupported')

    // workers unsupported
    vi.stubGlobal('Worker', undefined)
    expect(await detectCapability('workers')).toBe('unsupported')
  })

  it('env branches 5', async () => {
    // Android
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36',
      platform: 'Linux armv8l',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 8,
      maxTouchPoints: 5,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.os.name).toBe('Android')

    // generic sensors available (secure)
    vi.stubGlobal('window', {
      isSecureContext: true,
      Accelerometer: function () {},
    } as unknown as Window)
    expect(await detectCapability('genericSensors')).toBe('available')

    // camera permissions query throws
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: () => {},
        enumerateDevices: async () => [{ kind: 'videoinput' }],
      },
      permissions: {
        query: async () => {
          throw new Error('no')
        },
      },
    } as unknown as Navigator)
    expect(await detectCapability('camera')).toBe('needs-permission')
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: () => {},
        enumerateDevices: async () => [{ kind: 'videoinput' }],
      },
      permissions: { query: async () => ({ state: 'prompt' }) },
    } as unknown as Navigator)
    expect(await detectCapability('camera')).toBe('needs-permission')
  })

  it('env branches 6', async () => {
    // iPad without OS match
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (iPad) AppleWebKit/605.1.15',
      platform: 'iPad',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 5,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.os.name).toBe('Unknown')
  })

  it('detectCapability no window', async () => {
    vi.stubGlobal('window', undefined)
    expect(await detectCapability('webgl')).toBe('unsupported')
    vi.unstubAllGlobals()
  })

  // removed outer-catch test

  it('detectCapability default', async () => {
    const res = await detectCapability('not-a-capability' as never)
    expect(res).toBe('unsupported')
  })

  it('detectCapabilities catch', async () => {
    const w = {} as Record<string, unknown>
    Object.defineProperty(w, 'isSecureContext', {
      get() {
        throw new Error('boom')
      },
    })
    vi.stubGlobal('window', w)
    const res = await detectCapabilities(['camera'])
    expect(res.camera).toBe('unsupported')
    vi.unstubAllGlobals()
  })

  it('env branches cros else', async () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
      userAgentData: {
        brands: [{ brand: 'Google Chrome', version: '120' }],
        mobile: false,
        platform: 'Windows',
        getHighEntropyValues: async () => ({
          platformVersion: '10.0.0',
          fullVersionList: [{ brand: 'Google Chrome', version: '120' }],
        }),
      },
      platform: 'Win32',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.os.name).toBe('Windows')
  })

  it('env branches cros else 2', async () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
      userAgentData: {
        brands: [{ brand: 'Google Chrome', version: '120' }],
        mobile: false,
        platform: 'Linux',
        getHighEntropyValues: async () => ({
          platformVersion: '1.0.0',
          fullVersionList: [{ brand: 'Google Chrome', version: '120' }],
        }),
      },
      platform: 'Linux x86_64',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.os.name).not.toBe('ChromeOS')
  })

  it('env branches final', async () => {
    // Windows non-10.0
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Windows NT 6.1; Win64; x64)',
      platform: 'Win32',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env = await getEnvironment()
    expect(env.os.version).toBe('6.1')

    // microphone granted with device
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getUserMedia: () => {},
        enumerateDevices: async () => [{ kind: 'audioinput' }],
      },
      permissions: { query: async () => ({ state: 'granted' }) },
    } as unknown as Navigator)
    expect(await detectCapability('microphone')).toBe('available')

    // outputSelection unsupported
    const proto = HTMLMediaElement.prototype as unknown as Record<string, unknown>
    const had = proto.setSinkId
    delete proto.setSinkId
    expect(await detectCapability('outputSelection')).toBe('unsupported')
    if (had !== undefined) proto.setSinkId = had

    // gamepad getGamepads null
    vi.stubGlobal('navigator', { getGamepads: () => null } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    expect(await detectCapability('gamepad')).toBe('not-detected')
  })

  it('parse branches', async () => {
    const cases = [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0',
      'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (X11; CrOS x86_64 15604.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
      'Opera/9.80 (Windows NT 6.1; U; en) Presto/2.12.388 Version/12.18',
      'Mozilla/5.0 (Linux; Android 10; SM-G973F) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/12.0 Chrome/79.0 Mobile Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:120.0) Gecko/20100101 Firefox/120.0',
    ]
    for (const ua of cases) {
      vi.stubGlobal('navigator', {
        userAgent: ua,
        platform: 'X11',
        languages: ['en'],
        language: 'en',
        hardwareConcurrency: 4,
        maxTouchPoints: 0,
      } as unknown as Navigator)
      vi.stubGlobal('window', {
        isSecureContext: true,
        screen: { width: 1, height: 1, colorDepth: 24 },
        devicePixelRatio: 1,
      } as unknown as Window)
      vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
      const env = await getEnvironment()
      expect(env.browser.name).toBeTruthy()
    }
    // Safari fallback without version
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Safari/605.1.15',
      platform: 'MacIntel',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    let env = await getEnvironment()
    expect(env.browser.name).toBe('Safari')
    // Unknown
    vi.stubGlobal('navigator', {
      userAgent: 'FooBar/1.0',
      platform: 'X11',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    env = await getEnvironment()
    expect(env.browser.name).toBe('Unknown')
    expect(env.os.name).toBe('Unknown')
    // iPad without OS
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      platform: 'iPad',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 5,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
  })

  it('uaData OS variants', async () => {
    const platforms = [
      {
        platform: 'Windows',
        ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
        os: 'Windows',
      },
      {
        platform: 'macOS',
        ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
        os: 'macOS',
      },
      {
        platform: 'Android',
        ua: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36',
        os: 'Android',
      },
      {
        platform: 'iOS',
        ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        os: 'iOS',
      },
      {
        platform: 'Chrome OS',
        ua: 'Mozilla/5.0 (X11; CrOS x86_64 15604.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
        os: 'ChromeOS',
      },
    ]
    for (const p of platforms) {
      vi.stubGlobal('navigator', {
        userAgent: p.ua,
        userAgentData: {
          brands: [{ brand: 'Google Chrome', version: '120' }],
          mobile: false,
          platform: p.platform,
          getHighEntropyValues: async () => ({
            platformVersion: '10.0.0',
            fullVersionList: [{ brand: 'Google Chrome', version: '120' }],
          }),
        },
        platform: p.platform,
        languages: ['en'],
        language: 'en',
        hardwareConcurrency: 4,
        maxTouchPoints: 0,
      } as unknown as Navigator)
      vi.stubGlobal('window', {
        isSecureContext: true,
        screen: { width: 1, height: 1, colorDepth: 24 },
        devicePixelRatio: 1,
      } as unknown as Window)
      vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
      const env = await getEnvironment()
      expect(env.os.name).toBe(p.os)
    }
    // Edge/Opera/Samsung brands
    for (const brand of ['Microsoft Edge', 'Opera', 'Samsung Internet']) {
      vi.stubGlobal('navigator', {
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
        userAgentData: {
          brands: [{ brand, version: '120' }],
          mobile: false,
          platform: 'Windows',
          getHighEntropyValues: async () => ({
            platformVersion: '10.0.0',
            fullVersionList: [{ brand, version: '120' }],
          }),
        },
        platform: 'Win32',
        languages: ['en'],
        language: 'en',
        hardwareConcurrency: 4,
        maxTouchPoints: 0,
      } as unknown as Navigator)
      vi.stubGlobal('window', {
        isSecureContext: true,
        screen: { width: 1, height: 1, colorDepth: 24 },
        devicePixelRatio: 1,
      } as unknown as Window)
      vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
      const env = await getEnvironment()
      expect(env.browser.name).toBeTruthy()
    }
    // uaData chosen fallback (brands empty -> last)
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
      userAgentData: {
        brands: [],
        mobile: false,
        platform: 'Windows',
        getHighEntropyValues: async () => ({
          platformVersion: '10.0.0',
          fullVersionList: [{ brand: 'Foo', version: '1' }],
        }),
      },
      platform: 'Win32',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env2 = await getEnvironment()
    expect(env2.browser.name).toBe('Foo')
    // uaData mobile true
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
      userAgentData: {
        brands: [{ brand: 'Google Chrome', version: '120' }],
        mobile: true,
        platform: 'Windows',
        getHighEntropyValues: async () => ({
          platformVersion: '10.0.0',
          fullVersionList: [{ brand: 'Google Chrome', version: '120' }],
        }),
      },
      platform: 'Win32',
      languages: ['en'],
      language: 'en',
      hardwareConcurrency: 4,
      maxTouchPoints: 0,
    } as unknown as Navigator)
    vi.stubGlobal('window', {
      isSecureContext: true,
      screen: { width: 1, height: 1, colorDepth: 24 },
      devicePixelRatio: 1,
    } as unknown as Window)
    vi.stubGlobal('screen', { width: 1, height: 1, colorDepth: 24 })
    const env3 = await getEnvironment()
    expect(env3.mobile).toBe(true)
  })

  it('env no globals', async () => {
    vi.stubGlobal('window', undefined)
    vi.stubGlobal('navigator', undefined)
    vi.stubGlobal('Intl', undefined)
    const env = await getEnvironment()
    expect(env.browser.name).toBe('Unknown')
    expect(env.cores).toBeNull()
    expect(env.memoryGb).toBeNull()
    expect(env.touchPoints).toBe(0)
    expect(env.languages).toEqual([])
    vi.unstubAllGlobals()
  })

  it('touch available', async () => {
    vi.stubGlobal('navigator', { maxTouchPoints: 2 } as unknown as Navigator)
    vi.stubGlobal('window', { isSecureContext: true } as unknown as Window)
    expect(await detectCapability('touch')).toBe('available')
  })

  // D1: a phone reports 2.5999999046325684, so the raw value must never reach
  // the UI. At most two decimals, trailing zeros dropped.
  it('formatDpr drops the float tail and trailing zeros', () => {
    expect(formatDpr(2.5999999046325684)).toBe('2.6x')
    expect(formatDpr(3)).toBe('3x')
    expect(formatDpr(1.5)).toBe('1.5x')
    expect(formatDpr(2.25)).toBe('2.25x')
    expect(formatDpr(2.999)).toBe('3x')
    expect(formatDpr(1.3333333)).toBe('1.33x')
  })

  it('formatDpr falls back to 1x for a bad value', () => {
    expect(formatDpr(0)).toBe('1x')
    expect(formatDpr(-2)).toBe('1x')
    expect(formatDpr(Number.NaN)).toBe('1x')
    expect(formatDpr(Number.POSITIVE_INFINITY)).toBe('1x')
  })
})
