import type { DeviceProfile } from './types'

/** The signals `detectProfile` needs. All of them are cheap and read-only. */
export interface ProfileSignals {
  /** navigator.userAgent */
  ua: string
  /** navigator.userAgentData?.mobile — the UA-CH signal, when the browser has it */
  uaDataMobile?: boolean
  /** navigator.maxTouchPoints */
  maxTouchPoints: number
  /** matchMedia('(pointer: coarse)').matches */
  coarsePointer: boolean
  /** matchMedia('(hover: none)').matches */
  hoverNone: boolean
  /** min(screen.width, screen.height) in CSS px */
  shortSide: number
}

const IPHONE = /iPhone|iPod/i
const IPAD = /iPad/i
const ANDROID = /Android/i
const MOBILE = /Mobile/i
const MACINTOSH = /Macintosh/i

/**
 * M1: the one place that decides what kind of device this is.
 *
 * Order matters — the UA-CH / UA rules come first because a phone that reports a
 * desktop UA (iPadOS in desktop mode) would otherwise be classified by its
 * pointer, and a Windows touch laptop must stay desktop because it has a fine
 * pointer and hover.
 */
export function detectProfile(signals: ProfileSignals): DeviceProfile {
  const { ua, uaDataMobile, maxTouchPoints, coarsePointer, hoverNone, shortSide } = signals

  // 1. Phones, by the strongest signal first.
  if (uaDataMobile === true) return 'phone'
  if (IPHONE.test(ua)) return 'phone'
  if (ANDROID.test(ua) && MOBILE.test(ua)) return 'phone'

  // 2. Tablets.
  if (IPAD.test(ua)) return 'tablet'
  if (ANDROID.test(ua)) return 'tablet' // Android without "Mobile"
  // iPadOS reports a desktop Macintosh UA; touch is what gives it away.
  if (MACINTOSH.test(ua) && maxTouchPoints > 1) return 'tablet'

  // 3. No UA hint: fall back to the pointer and the screen size.
  if (coarsePointer && hoverNone) return shortSide < 600 ? 'phone' : 'tablet'

  // 4. A fine pointer with hover is a computer, whatever the screen size.
  return 'desktop'
}

/** M1: read the signals from a window (or any object shaped like one). */
export function readSignals(win: Window): ProfileSignals {
  const nav = win.navigator
  const uaData = (nav as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData
  const screen = win.screen
  const shortSide = Math.min(screen.width, screen.height)
  return {
    ua: nav.userAgent,
    uaDataMobile: uaData?.mobile,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    coarsePointer: win.matchMedia?.('(pointer: coarse)').matches ?? false,
    hoverNone: win.matchMedia?.('(hover: none)').matches ?? false,
    shortSide,
  }
}

/** M1: detect from a live window. */
export function detectFromWindow(win: Window): DeviceProfile {
  return detectProfile(readSignals(win))
}

export const PROFILE_STORAGE_KEY = 'pc-test-online:device-profile'
export const PROFILE_QUERY_PARAM = 'device'

export function isDeviceProfile(value: unknown): value is DeviceProfile {
  return value === 'desktop' || value === 'phone' || value === 'tablet'
}

/** M1: the query override (?device=phone) — testing and e2e, never persisted. */
export function readQueryProfile(search: string): DeviceProfile | null {
  const params = new URLSearchParams(search)
  const raw = params.get(PROFILE_QUERY_PARAM)
  return isDeviceProfile(raw) ? raw : null
}

/** M1: the stored override. A blocked or full localStorage is not an error. */
export function readStoredProfile(
  storage: Storage | undefined = safeStorage(),
): DeviceProfile | null {
  if (!storage) return null
  try {
    const raw = storage.getItem(PROFILE_STORAGE_KEY)
    return isDeviceProfile(raw) ? raw : null
  } catch {
    return null
  }
}

export function writeStoredProfile(
  profile: DeviceProfile | null,
  storage: Storage | undefined = safeStorage(),
): void {
  if (!storage) return
  try {
    if (profile === null) storage.removeItem(PROFILE_STORAGE_KEY)
    else storage.setItem(PROFILE_STORAGE_KEY, profile)
  } catch {
    // A private-mode or full localStorage must never break the switch.
  }
}

function safeStorage(): Storage | undefined {
  try {
    if (typeof localStorage === 'undefined') return undefined
    const probe = '__pc_test_profile_probe__'
    localStorage.setItem(probe, '1')
    localStorage.removeItem(probe)
    return localStorage
  } catch {
    return undefined
  }
}
