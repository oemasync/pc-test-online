import type { Component } from 'vue'

export type TestStatus = 'pending' | 'running' | 'passed' | 'failed' | 'skipped'

export type MetricValue = string | number | boolean | null

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

/** The leaf values a `TestResult.details` map may hold. */
export type DetailLeaf = string | number | boolean

export interface Metric {
  key: string
  labelKey: string
  value: MetricValue
  unit?: string
  tone?: Tone
  hintKey?: string
}

export type Verdict = 'pass' | 'fail'

export interface Suggestion {
  verdict: Verdict
  reasonKey: string
  params?: Record<string, string | number>
}

export type CapabilityId =
  | 'camera'
  | 'microphone'
  | 'audioOutput'
  | 'outputSelection'
  | 'gamepad'
  | 'battery'
  | 'motionSensors'
  | 'genericSensors'
  | 'touch'
  | 'fullscreen'
  | 'vibration'
  // M2-NEWMODS: phone/tablet modules. Appended in one block.
  | 'location'
  | 'nfc'
  | 'wakeLock'
  | 'webgl'
  | 'webgl2'
  | 'workers'

export type CapabilityState =
  // R3: capabilities that have not been probed yet are 'unknown', not
  // 'available'. Reporting them as available is what let the shell send a
  // visitor into a module that cannot run.
  | 'unknown'
  | 'available'
  | 'needs-permission'
  | 'denied'
  | 'unsupported'
  | 'insecure-context'
  | 'not-detected'

export interface TestResult {
  id: string
  status: TestStatus
  startedAt?: number
  finishedAt?: number
  durationMs: number
  details: Record<string, string | number | boolean>
  note?: string
  activeMs?: number
  visits?: number
  metrics?: Metric[]
  suggestion?: Suggestion
}

// M1: a device profile is the shape of the check. Every module declares where
// it belongs per profile; the flow, the progress, the score and the report all
// read the active profile.
export type DeviceProfile = 'desktop' | 'phone' | 'tablet'

// M1: 'flow' modules are the check (scored, counted, in prev/next); 'extra'
// modules are shown and measured but never block, score or appear in the report.
export type Placement = 'flow' | 'extra'

export type ModuleCategory = 'input' | 'av' | 'display' | 'system' | 'performance'

export interface TestModule {
  id: string
  order: number
  // A lucide-vue-next component rendered as the module glyph.
  icon: Component
  titleKey: string
  descriptionKey: string
  component: () => Promise<Component | { default: Component }>
  isSupported?: () => boolean
  capability?: CapabilityId
  category?: ModuleCategory
  estimatedSeconds?: number
  // M1: where this module belongs in each profile. A missing key means the
  // module is not shown at all in that profile (a direct URL still opens it).
  profiles: Partial<Record<DeviceProfile, Placement>>
  // M1: optional per-profile order. Falls back to `order` (the desktop order),
  // so desktop needs no entries.
  profileOrder?: Partial<Record<DeviceProfile, number>>
}
