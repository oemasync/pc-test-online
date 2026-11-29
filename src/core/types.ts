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

export interface TestModule {
  id: string
  order: number
  // A single emoji (or short text) rendered as-is in the overview grid card.
  icon: string
  titleKey: string
  descriptionKey: string
  component: () => Promise<Component | { default: Component }>
  isSupported?: () => boolean
  capability?: CapabilityId
  category?: 'input' | 'av' | 'display' | 'system' | 'performance'
  estimatedSeconds?: number
}