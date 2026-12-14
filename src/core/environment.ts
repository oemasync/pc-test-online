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
    const m = t.re.exec(ua)
    if (m) return { name: t.name, version: m[1] ?? '' }
  }
  if (/Safari/.test(ua)) return { name: 'Safari', version: '' }
  return { name: 'Unknown', version: '' }
}

function parseOs(ua: string): { name: string; version: string } {
  let m = /Windows NT ([\d.]+)/.exec(ua)
  if (m) {
    const nt = m[1] ?? ''
    const version = nt === '10.0' ? '10/11' : nt
    return { name: 'Windows', version }
  }
  m = /Mac OS X ([\d_]+)/.exec(ua)
  if (m) return { name: 'macOS', version: (m[1] ?? '').replace(/_/g, '.') }
  const iphone = /iPhone OS ([\d_]+)/.exec(ua)
  if (iphone) return { name: 'iOS', version: (iphone[1] ?? '').replace(/_/g, '.') }
  if (/iPad/.test(ua)) {
    const mm = /OS ([\d_]+)/.exec(ua)
    if (mm) return { name: 'iOS', version: (mm[1] ?? '').replace(/_/g, '.') }
  }
  m = /Android ([\d.]+)/.exec(ua)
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

function pickLanguages(nav: (Navigator & { language?: string }) | undefined): string[] {
  if (nav?.languages) return [...nav.languages]
  return nav?.language ? [nav.language] : []
}

const PLATFORM_OS: ReadonlyArray<readonly [RegExp, string]> = [
  [/windows/i, 'Windows'],
  [/macos/i, 'macOS'],
  [/android/i, 'Android'],
  [/ios/i, 'iOS'],
  [/chrome os/i, 'ChromeOS'],
  [/cros/i, 'ChromeOS'],
]

function osFromPlatformVersion(
  platform: string,
  version: string,
): { name: string; version: string } {
  for (const [re, name] of PLATFORM_OS) {
    if (re.test(platform)) return { name, version }
  }
  return { name: '', version: '' }
}

async function enrichFromUserAgentData(
  uaData: NavigatorUAData,
  fallback: {
    browser: { name: string; version: string }
    os: { name: string; version: string }
    platform: string
    mobile: boolean
  },
): Promise<{
  browser: { name: string; version: string }
  os: { name: string; version: string }
  platform: string
  mobile: boolean
}> {
  try {
    const he = await uaData.getHighEntropyValues(['platformVersion', 'fullVersionList'])
    const brands = he.fullVersionList ?? uaData.brands
    const edge = brands.find((b) => /edge/i.test(b.brand))
    const opera = brands.find((b) => /opera/i.test(b.brand))
    const samsung = brands.find((b) => /samsung/i.test(b.brand))
    const chrome = brands.find((b) => /chrome/i.test(b.brand))
    const chosen = edge ?? opera ?? samsung ?? chrome ?? brands[brands.length - 1]
    let browser = fallback.browser
    const nameMap: Record<string, string> = {
      'Microsoft Edge': 'Edge',
      'Google Chrome': 'Chrome',
      Opera: 'Opera',
      'Samsung Internet': 'Samsung Internet',
    }
    if (chosen) {
      browser = { name: nameMap[chosen.brand] ?? chosen.brand, version: chosen.version }
    }
    const platform = uaData.platform || fallback.platform
    let os = fallback.os
    if (he.platformVersion) {
      const named = osFromPlatformVersion(platform, he.platformVersion)
      if (named.name) os = named
    }
    return { browser, os, platform, mobile: uaData.mobile }
  } catch {
    // fall back to UA parsing
    return fallback
  }
}

export async function getEnvironment(): Promise<EnvironmentInfo> {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const uaData =
    typeof navigator !== 'undefined'
      ? (navigator as { userAgentData?: NavigatorUAData }).userAgentData
      : undefined

  let browser = parseBrowser(ua)
  let os = parseOs(ua)
  // `navigator.platform` is deprecated (S2972); read it through a structural
  // alias — the value is still the only pre-userAgentData platform signal.
  const navWithPlatform =
    typeof navigator !== 'undefined' ? (navigator as Navigator & { platform?: string }) : undefined
  let platform = navWithPlatform?.platform || ''
  let mobile = false

  if (uaData) {
    const enriched = await enrichFromUserAgentData(uaData, { browser, os, platform, mobile })
    browser = enriched.browser
    os = enriched.os
    platform = enriched.platform
    mobile = enriched.mobile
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
    languages: pickLanguages(nav),
    timeZone:
      typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || '' : '',
  }
}

type SimpleProbe = () => CapabilityState

function motionProbe(): SimpleProbe {
  return () => {
    if (!('DeviceMotionEvent' in window)) return 'unsupported'
    if (
      typeof (DeviceMotionEvent as { requestPermission?: unknown }).requestPermission === 'function'
    )
      return 'needs-permission'
    return 'available'
  }
}

const SIMPLE_PROBES: Record<
  Exclude<CapabilityId, 'camera' | 'microphone'>,
  (secure: boolean) => SimpleProbe
> = {
  audioOutput: () => () => (typeof AudioContext !== 'undefined' ? 'available' : 'unsupported'),
  outputSelection: () => () =>
    'setSinkId' in HTMLMediaElement.prototype ? 'available' : 'unsupported',
  gamepad: () => () => {
    if (!('getGamepads' in navigator)) return 'unsupported'
    const pads = navigator.getGamepads?.() ?? []
    return Array.from(pads).some((p) => p !== null) ? 'available' : 'not-detected'
  },
  battery: () => () => ('getBattery' in navigator ? 'available' : 'unsupported'),
  motionSensors: () => motionProbe(),
  genericSensors: (secure) => () => {
    if (!('Accelerometer' in window) && !('Gyroscope' in window)) return 'unsupported'
    if (!secure) return 'insecure-context'
    return 'available'
  },
  touch: () => () => {
    if (navigator.maxTouchPoints > 0) return 'available'
    if ('ontouchstart' in window || typeof PointerEvent !== 'undefined') return 'not-detected'
    return 'unsupported'
  },
  fullscreen: () => () => (document.fullscreenEnabled ? 'available' : 'unsupported'),
  vibration: () => () => ('vibrate' in navigator ? 'available' : 'unsupported'),
  location: () => () => ('geolocation' in navigator ? 'available' : 'unsupported'),
  nfc: () => () => ('NDEFReader' in window ? 'available' : 'unsupported'),
  wakeLock: (secure) => () => {
    if (!('wakeLock' in navigator)) return 'unsupported'
    if (!secure) return 'insecure-context'
    return 'available'
  },
  webgl: () => () => webglProbe('webgl'),
  webgl2: () => () => webglProbe('webgl2'),
  workers: () => () => (typeof Worker === 'function' ? 'available' : 'unsupported'),
}

function webglProbe(kind: 'webgl' | 'webgl2'): CapabilityState {
  try {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext(kind)
    return ctx ? 'available' : 'unsupported'
  } catch {
    return 'unsupported'
  }
}

async function mediaProbe(id: 'camera' | 'microphone', secure: boolean): Promise<CapabilityState> {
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

export async function detectCapability(id: CapabilityId): Promise<CapabilityState> {
  if (typeof window === 'undefined') return 'unsupported'
  const secure = Boolean(window.isSecureContext)
  if (id === 'camera' || id === 'microphone') return mediaProbe(id, secure)
  const probe = SIMPLE_PROBES[id]
  return probe ? probe(secure)() : 'unsupported'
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
