import { computed, ref } from 'vue'
import type { Ref } from 'vue'
import type { DeviceProfile } from '@/core/types'
import {
  PROFILE_QUERY_PARAM,
  detectFromWindow,
  isDeviceProfile,
  readQueryProfile,
  readStoredProfile,
  writeStoredProfile,
} from '@/core/deviceProfile'

/**
 * M1: the one device profile for the whole app.
 *
 * Precedence: `?device=phone|tablet|desktop` (testing and e2e, never persisted),
 * then a localStorage override, then detection. The state is module-level, so
 * every component that calls this sees the same value and switching re-filters
 * everything live, with no reload.
 */
const detected: Ref<DeviceProfile> = ref(readDetected())
const override: Ref<DeviceProfile | null> = ref(readInitialOverride())

function readDetected(): DeviceProfile {
  try {
    if (typeof window !== 'undefined') return detectFromWindow(window)
  } catch {
    // A hostile or partial window must not break the app.
  }
  return 'desktop'
}

function readInitialOverride(): DeviceProfile | null {
  try {
    if (typeof window !== 'undefined') {
      const fromQuery = readQueryProfile(window.location.search)
      if (fromQuery) return fromQuery
    }
  } catch {
    // ignore
  }
  return readStoredProfile()
}

/** M1: the active profile. */
const profile = computed<DeviceProfile>(() => override.value ?? detected.value)

/**
 * M1: set the profile, or `null` to go back to detection. The query override
 * wins over everything, so a `?device=` URL stays authoritative until it is
 * removed; otherwise the choice is stored.
 */
function setProfile(next: DeviceProfile | null): void {
  if (next !== null && !isDeviceProfile(next)) return
  try {
    if (typeof window !== 'undefined' && readQueryProfile(window.location.search)) {
      // The query is the highest precedence: reflect the choice there so the
      // switch and the URL cannot disagree, without a reload.
      const url = new URL(window.location.href)
      if (next === null) url.searchParams.delete(PROFILE_QUERY_PARAM)
      else url.searchParams.set(PROFILE_QUERY_PARAM, next)
      window.history.replaceState(null, '', url.toString())
      // Audit M1 r1 #7: "auto" must fall back to the STORED override, not jump
      // straight to detection — otherwise the screen and a reload disagree.
      override.value = next ?? readStoredProfile()
      return
    }
  } catch {
    // ignore
  }
  override.value = next
  writeStoredProfile(next)
}

export function useDeviceProfile(): {
  profile: Ref<DeviceProfile>
  detected: Ref<DeviceProfile>
  /** The raw override: null means "auto" (follow detection). */
  override: Ref<DeviceProfile | null>
  setProfile: (next: DeviceProfile | null) => void
} {
  return { profile, detected, override, setProfile }
}

/**
 * M1: the hidden-module note for a profile. A full sentence per profile, not the
 * capitalised switch label interpolated into one string — that produced
 * "not part of the Phone check" in English and "de Teléfono" in Spanish.
 */
export function notInCheckKey(profile: DeviceProfile): string {
  switch (profile) {
    case 'phone':
      return 'profile.notInCheckPhone'
    case 'tablet':
      return 'profile.notInCheckTablet'
    default:
      return 'profile.notInCheckDesktop'
  }
}

/** M1: the label key for a profile, used by the switch and the report header. */
export function profileLabelKey(profile: DeviceProfile): string {
  switch (profile) {
    case 'phone':
      return 'profile.phone'
    case 'tablet':
      return 'profile.tablet'
    default:
      return 'profile.desktop'
  }
}

/**
 * M3: the health report title for a profile. The desktop key keeps the
 * historic wording ("Your PC health report"); a phone or tablet report
 * names the device it actually checked.
 */
export function reportTitleKey(profile: DeviceProfile): string {
  switch (profile) {
    case 'phone':
      return 'report.titlePhone'
    case 'tablet':
      return 'report.titleTablet'
    default:
      return 'report.title'
  }
}

/**
 * M3: the exported document title for a profile — the same device wording
 * as `reportTitleKey`, in the `<title>` form the download has always used.
 */
export function reportExportTitleKey(profile: DeviceProfile): string {
  switch (profile) {
    case 'phone':
      return 'report.exportTitlePhone'
    case 'tablet':
      return 'report.exportTitleTablet'
    default:
      return 'report.exportTitle'
  }
}
