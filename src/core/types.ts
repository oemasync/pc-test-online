import type { Component } from 'vue'

export type TestStatus = 'pending' | 'running' | 'passed' | 'failed' | 'skipped'

export type MetricValue = string | number | boolean | null

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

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

// U4: 'extras' are optional modules (gamepad). They are shown in the rail and
// the home grid but are never part of the main flow, the progress count, the
// health score or the report totals.
export type ModuleCategory = 'input' | 'av' | 'display' | 'system' | 'performance' | 'extras'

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
}
