import type { EnvironmentInfo } from './environment'
import type { HealthScore } from './score'
import type { DeviceProfile, MetricValue, TestResult } from './types'
import type { ReportV2 } from './report'

const STORAGE_KEY = 'pc-test-online:history'
const MAX_ENTRIES = 10

export interface HistoryEntry {
  id: string
  savedAt: string
  /** M1: the profile this entry was recorded under. */
  profile?: DeviceProfile
  score: HealthScore
  environment: Pick<EnvironmentInfo, 'browser' | 'os'> | null
  results: Array<Pick<TestResult, 'id' | 'status' | 'activeMs' | 'metrics'>>
}

function safeStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null
    // probe
    const k = '__pc_test_probe__'
    localStorage.setItem(k, '1')
    localStorage.removeItem(k)
    return localStorage
  } catch {
    return null
  }
}

function newId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
  } catch {
    // ignore
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function readEntries(): HistoryEntry[] {
  const storage = safeStorage()
  if (!storage) return []
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const out: HistoryEntry[] = []
    for (const item of parsed) {
      if (isHistoryEntry(item)) out.push(item)
    }
    return out
  } catch {
    return []
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function hasValidScore(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (typeof value.score !== 'number' && value.score !== null) return false
  if (!['A', 'B', 'C', 'D', 'F', null].includes(value.grade as string | null)) return false
  return (
    typeof value.passed === 'number' &&
    typeof value.failed === 'number' &&
    typeof value.skipped === 'number' &&
    typeof value.untested === 'number' &&
    typeof value.total === 'number'
  )
}

function hasValidEnvironment(value: unknown): boolean {
  if (value === null) return true
  if (!isRecord(value)) return false
  return isRecord(value.browser) && isRecord(value.os)
}

function hasValidResults(value: unknown): boolean {
  if (!Array.isArray(value)) return false
  return value.every((r) => {
    if (!isRecord(r)) return false
    if (typeof r.id !== 'string' || typeof r.status !== 'string') return false
    return r.activeMs === undefined || typeof r.activeMs === 'number'
  })
}

function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (!isRecord(value)) return false
  if (typeof value.id !== 'string' || typeof value.savedAt !== 'string') return false
  return (
    hasValidScore(value.score) &&
    hasValidEnvironment(value.environment) &&
    hasValidResults(value.results)
  )
}

function writeEntries(entries: HistoryEntry[]): void {
  const storage = safeStorage()
  if (!storage) return
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(entries))
  } catch {
    // ignore (quota etc.)
  }
}

export function saveToHistory(report: ReportV2): HistoryEntry {
  const entry: HistoryEntry = {
    id: newId(),
    savedAt: new Date().toISOString(),
    // M1: an entry keeps its own profile; the report reads it back.
    ...(report.profile ? { profile: report.profile } : {}),
    score: report.score,
    environment: report.environment
      ? { browser: report.environment.browser, os: report.environment.os }
      : null,
    results: report.results.map((r) => ({
      id: r.id,
      status: r.status,
      activeMs: r.activeMs,
      metrics: r.metrics,
    })),
  }
  const entries = [entry, ...readEntries()].slice(0, MAX_ENTRIES)
  writeEntries(entries)
  return entry
}

export function listHistory(): HistoryEntry[] {
  return readEntries()
}

export function removeFromHistory(id: string): void {
  const entries = readEntries().filter((e) => e.id !== id)
  writeEntries(entries)
}

export function clearHistory(): void {
  const storage = safeStorage()
  if (!storage) return
  try {
    storage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

type MetricDelta = { id: string; key: string; previous: MetricValue; current: MetricValue }

function metricMapOf(entry: HistoryEntry): Map<string, Map<string, MetricValue>> {
  const prevMap = new Map<string, Map<string, MetricValue>>()
  for (const r of entry.results) {
    const m = new Map<string, MetricValue>()
    for (const metric of r.metrics ?? []) {
      m.set(metric.key, metric.value)
    }
    prevMap.set(r.id, m)
  }
  return prevMap
}

function changedMetric(
  id: string,
  metric: { key: string; value: MetricValue },
  prevMetrics: Map<string, MetricValue>,
): MetricDelta | null {
  if (typeof metric.value !== 'number') return null
  const p = prevMetrics.get(metric.key)
  if (typeof p !== 'number' || p === metric.value) return null
  return { id, key: metric.key, previous: p, current: metric.value }
}

export function compareWithPrevious(current: ReportV2): MetricDelta[] {
  const entries = readEntries()
  if (entries.length === 0) return []
  const prevMap = metricMapOf(entries[0]!)
  const out: MetricDelta[] = []
  for (const r of current.results) {
    const prevMetrics = prevMap.get(r.id)
    if (!prevMetrics) continue
    for (const metric of r.metrics ?? []) {
      const delta = changedMetric(r.id, metric, prevMetrics)
      if (delta) out.push(delta)
    }
  }
  return out
}
