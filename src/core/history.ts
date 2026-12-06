import type { EnvironmentInfo } from './environment'
import type { HealthScore } from './score'
import type { DeviceProfile, TestResult } from './types'
import type { MetricValue } from './types'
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

function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const v = value as Record<string, unknown>
  if (typeof v.id !== 'string') return false
  if (typeof v.savedAt !== 'string') return false
  if (typeof v.score !== 'object' || v.score === null || Array.isArray(v.score)) return false
  const sc = v.score as Record<string, unknown>
  if (typeof sc.score !== 'number' && sc.score !== null) return false
  if (!['A', 'B', 'C', 'D', 'F', null].includes(sc.grade as string | null)) return false
  if (typeof sc.passed !== 'number') return false
  if (typeof sc.failed !== 'number') return false
  if (typeof sc.skipped !== 'number') return false
  if (typeof sc.untested !== 'number') return false
  if (typeof sc.total !== 'number') return false
  if (v.environment !== null) {
    if (typeof v.environment !== 'object' || Array.isArray(v.environment)) return false
    const e = v.environment as Record<string, unknown>
    if (typeof e.browser !== 'object' || e.browser === null) return false
    if (typeof e.os !== 'object' || e.os === null) return false
  }
  if (!Array.isArray(v.results)) return false
  for (const r of v.results) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return false
    const rr = r as Record<string, unknown>
    if (typeof rr.id !== 'string') return false
    if (typeof rr.status !== 'string') return false
    if (rr.activeMs !== undefined && typeof rr.activeMs !== 'number') return false
  }
  return true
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

export function compareWithPrevious(
  current: ReportV2,
): Array<{ id: string; key: string; previous: MetricValue; current: MetricValue }> {
  const out: Array<{ id: string; key: string; previous: MetricValue; current: MetricValue }> = []
  const entries = readEntries()
  if (entries.length === 0) return out
  const prev = entries[0]!
  const prevMap = new Map<string, Map<string, MetricValue>>()
  for (const r of prev.results) {
    const m = new Map<string, MetricValue>()
    for (const metric of r.metrics ?? []) {
      m.set(metric.key, metric.value)
    }
    prevMap.set(r.id, m)
  }
  for (const r of current.results) {
    const prevMetrics = prevMap.get(r.id)
    if (!prevMetrics) continue
    for (const metric of r.metrics ?? []) {
      if (typeof metric.value !== 'number') continue
      const p = prevMetrics.get(metric.key)
      if (p === undefined) continue
      if (typeof p !== 'number') continue
      if (p !== metric.value) {
        out.push({ id: r.id, key: metric.key, previous: p, current: metric.value })
      }
    }
  }
  return out
}
