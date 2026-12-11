import type { CapabilityId, CapabilityState } from './types'

interface NavigatorUADataBrand {
  brand: string
  version: string
}

interface NavigatorUAData {
  brands: NavigatorUADataBrand[]
  mobile: boolean
  platform: string
  getHighEntropyValues: (hints: string[]) => Promise<{
    platformVersion?: string
    fullVersionList?: NavigatorUADataBrand[]
  }>
}

const ALL_CAPABILITY_IDS: CapabilityId[] = [
  'camera',
  'microphone',
  'audioOutput',
  'outputSelection',
  'gamepad',
  'battery',
  'motionSensors',
  'genericSensors',
  'touch',
  'fullscreen',
  'vibration',
  // M2-NEWMODS: phone/tablet modules. Appended in one block.
  'location',
  'nfc',
  'wakeLock',
  'webgl',
  'webgl2',
  'workers',
]

export interface EnvironmentInfo {
  browser: { name: string; version: string }
  os: { name: string; version: string }
  platform: string
  mobile: boolean
  secureContext: boolean
  cores: number | null
  memoryGb: number | null
  screen: { width: number; height: number; dpr: number; colorDepth: number }
  touchPoints: number
  languages: string[]
  timeZone: string
}

function parseBrowser(ua: string): { name: string; version: string } {
  const tests: { re: RegExp; name: string }[] = [
    { re: /Edg\/([\d.]+)/, name: 'Edge' },
    { re: /OPR\/([\d.]+)/, name: 'Opera' },
    { re: /Opera\/([\d.]+)/, name: 'Opera' },
    { re: /SamsungBrowser\/([\d.]+)/, name: 'Samsung Internet' },
    { re: /Firefox\/([\d.]+)/, name: 'Firefox' },
    { re: /Chrome\/([\d.]+)/, name: 'Chrome' },
    { re: /Version\/([\d.]+).*Safari/, name: 'Safari' },
  ]
  for (const t of tests) {
    const m = ua.match(t.re)
    if (m) return { name: t.name, version: m[1] ?? '' }
  }
  if (/Safari/.test(ua)) return { name: 'Safari', version: '' }
  return { name: 'Unknown', version: '' }
}

function parseOs(ua: string): { name: string; version: string } {
  let m = ua.match(/Windows NT ([\d.]+)/)
  if (m) {
    const nt = m[1] ?? ''
    const version = nt === '10.0' ? '10/11' : nt
    return { name: 'Windows', version }
  }
  m = ua.match(/Mac OS X ([\d_]+)/)
  if (m) return { name: 'macOS', version: (m[1] ?? '').replace(/_/g, '.') }
  const iphone = ua.match(/iPhone OS ([\d_]+)/)
  if (iphone) return { name: 'iOS', version: (iphone[1] ?? '').replace(/_/g, '.') }
  if (/iPad/.test(ua)) {
    const mm = ua.match(/OS ([\d_]+)/)
    if (mm) return { name: 'iOS', version: (mm[1] ?? '').replace(/_/g, '.') }
  }
  m = ua.match(/Android ([\d.]+)/)
  if (m) return { name: 'Android', version: m[1] ?? '' }
  if (/CrOS/.test(ua)) return { name: 'ChromeOS', version: '' }
  if (/Linux/.test(ua)) return { name: 'Linux', version: '' }
  return { name: 'Unknown', version: '' }
}

/**
 * The ONE device-memory formatter. `navigator.deviceMemory` is capped at 8 by
 * every browser, so 8 or more is reported as "≥ 8 GB" with the same caveat the
 * system test shows — the home page and the system module must never disagree.
 * Both args are locale keys so the caller stays i18n-driven.
 */
export function formatDeviceMemory(
  gb: number | null,
  cappedKey: string,
  notReportedKey: string,
): string {
  if (gb === null || !Number.isFinite(gb)) return notReportedKey
  return gb >= 8 ? cappedKey : `${gb} GB`
}

/**
 * The ONE device-pixel-ratio formatter, re-exported from the neutral shared
 * helper in `src/lib/dpr`: a phone reports 2.5999999046325684, not 2.6, so
 * the raw value must never be printed. The home "Your device" card and the
 * system test's Display section read it from here; the display module reads
 * the same implementation from `src/lib`, so the surfaces can never disagree.
 * Core must not depend on a test module's (lazily loaded) logic to get it.
 */
export { formatDpr } from '@/lib/dpr'

export async function getEnvironment(): Promise<EnvironmentInfo> {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const uaData =
    typeof navigator !== 'undefined'
      ? (navigator as { userAgentData?: NavigatorUAData }).userAgentData
      : undefined

  let browser = parseBrowser(ua)
  let os = parseOs(ua)
  let platform = typeof navigator !== 'undefined' ? navigator.platform || '' : ''
  let mobile = false

  if (uaData) {
    try {
      const he = await uaData.getHighEntropyValues(['platformVersion', 'fullVersionList'])
      const brands = he.fullVersionList ?? uaData.brands
      const edge = brands.find((b) => /edge/i.test(b.brand))
      const opera = brands.find((b) => /opera/i.test(b.brand))
      const samsung = brands.find((b) => /samsung/i.test(b.brand))
      const chrome = brands.find((b) => /chrome/i.test(b.brand))
      const chosen = edge ?? opera ?? samsung ?? chrome ?? brands[brands.length - 1]
      if (chosen) {
        const nameMap: Record<string, string> = {
          'Microsoft Edge': 'Edge',
          'Google Chrome': 'Chrome',
          Opera: 'Opera',
          'Samsung Internet': 'Samsung Internet',
        }
        browser = { name: nameMap[chosen.brand] ?? chosen.brand, version: chosen.version }
      }
      mobile = uaData.mobile
      platform = uaData.platform || platform
      if (he.platformVersion) {
        if (/windows/i.test(platform)) os = { name: 'Windows', version: he.platformVersion }
        else if (/macos/i.test(platform)) os = { name: 'macOS', version: he.platformVersion }
        else if (/android/i.test(platform)) os = { name: 'Android', version: he.platformVersion }
        else if (/ios/i.test(platform)) os = { name: 'iOS', version: he.platformVersion }
        else if (/chrome os/i.test(platform) || /cros/i.test(platform))
          os = { name: 'ChromeOS', version: he.platformVersion }
      }
    } catch {
      // fall back to UA parsing
    }
  }

  const screenObj = typeof window !== 'undefined' ? window.screen : undefined
  const nav = typeof navigator !== 'undefined' ? navigator : undefined

  return {
    browser,
    os,
    platform,
    mobile,
    secureContext: typeof window !== 'undefined' ? Boolean(window.isSecureContext) : false,
    cores: nav && typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
    memoryGb:
      nav && typeof (nav as { deviceMemory?: number }).deviceMemory === 'number'
        ? ((nav as { deviceMemory?: number }).deviceMemory ?? null)
        : null,
    screen: {
      width: screenObj?.width ?? 0,
      height: screenObj?.height ?? 0,
      dpr: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      colorDepth: screenObj?.colorDepth ?? 0,
    },
    touchPoints: nav ? nav.maxTouchPoints || 0 : 0,
    languages: nav?.languages ? [...nav.languages] : nav?.language ? [nav.language] : [],
    timeZone:
      typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || '' : '',
  }
}

export async function detectCapability(id: CapabilityId): Promise<CapabilityState> {
  if (typeof window === 'undefined') return 'unsupported'
  const secure = Boolean(window.isSecureContext)

  switch (id) {
    case 'camera':
    case 'microphone': {
      if (!secure) return 'insecure-context'
      const md = navigator.mediaDevices
      if (!md?.getUserMedia) return 'unsupported'
      const permName = (id === 'camera' ? 'camera' : 'microphone') as PermissionName
      let state: PermissionState | undefined
      try {
        const res = await navigator.permissions?.query({ name: permName })
        state = res?.state
      } catch {
        state = undefined
      }
      if (state === 'denied') return 'denied'
      if (state === 'granted') {
        try {
          const devices = await md.enumerateDevices()
          const kind = id === 'camera' ? 'videoinput' : 'audioinput'
          if (!devices.some((d) => d.kind === kind)) return 'not-detected'
        } catch {
          // ignore
        }
        return 'available'
      }
      return 'needs-permission'
    }
    case 'audioOutput':
      return typeof AudioContext !== 'undefined' ? 'available' : 'unsupported'
    case 'outputSelection':
      return 'setSinkId' in HTMLMediaElement.prototype ? 'available' : 'unsupported'
    case 'gamepad':
      if (!('getGamepads' in navigator)) return 'unsupported'
      {
        const pads = navigator.getGamepads?.() ?? []
        return Array.from(pads).some((p) => p !== null) ? 'available' : 'not-detected'
      }
    case 'battery':
      return 'getBattery' in navigator ? 'available' : 'unsupported'
    case 'motionSensors':
      if (!('DeviceMotionEvent' in window)) return 'unsupported'
      if (
        typeof (DeviceMotionEvent as { requestPermission?: unknown }).requestPermission ===
        'function'
      )
        return 'needs-permission'
      return 'available'
    case 'genericSensors':
      if (!('Accelerometer' in window) && !('Gyroscope' in window)) return 'unsupported'
      if (!secure) return 'insecure-context'
      return 'available'
    case 'touch':
      if (navigator.maxTouchPoints > 0) return 'available'
      if ('ontouchstart' in window || typeof PointerEvent !== 'undefined') return 'not-detected'
      return 'unsupported'
    case 'fullscreen':
      return document.fullscreenEnabled ? 'available' : 'unsupported'
    case 'vibration':
      return 'vibrate' in navigator ? 'available' : 'unsupported'
    case 'location':
      return 'geolocation' in navigator ? 'available' : 'unsupported'
    case 'nfc':
      return 'NDEFReader' in window ? 'available' : 'unsupported'
    case 'wakeLock':
      if (!('wakeLock' in navigator)) return 'unsupported'
      if (!secure) return 'insecure-context'
      return 'available'
    case 'webgl':
    case 'webgl2': {
      try {
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext(id === 'webgl' ? 'webgl' : 'webgl2')
        return ctx ? 'available' : 'unsupported'
      } catch {
        return 'unsupported'
      }
    }
    case 'workers':
      return typeof Worker === 'function' ? 'available' : 'unsupported'
    default:
      return 'unsupported'
  }
}

export async function detectCapabilities(
  ids?: CapabilityId[],
): Promise<Record<CapabilityId, CapabilityState>> {
  const list = ids ?? ALL_CAPABILITY_IDS
  const out = {} as Record<CapabilityId, CapabilityState>
  await Promise.all(
    list.map(async (id) => {
      try {
        out[id] = await detectCapability(id)
      } catch {
        out[id] = 'unsupported'
      }
    }),
  )
  return out
}

export function capabilityMessageKey(state: CapabilityState): string {
  return `capability.state.${state}`
}

export function isUsable(state: CapabilityState): boolean {
  return state === 'available' || state === 'needs-permission' || state === 'not-detected'
}
