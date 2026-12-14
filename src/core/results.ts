import { computed, readonly, ref } from 'vue'
import type { DetailLeaf, Metric, Suggestion, TestResult, TestStatus, Tone } from './types'

const STORAGE_KEY = 'pc-test-online:results'
const validStatuses: readonly TestStatus[] = ['pending', 'running', 'passed', 'failed', 'skipped']
const validTones: readonly Tone[] = ['neutral', 'success', 'warning', 'danger', 'info']

function isMetric(value: unknown): value is Metric {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const v = value as Record<string, unknown>
  if (typeof v.key !== 'string') return false
  if (typeof v.labelKey !== 'string') return false
  if (v.value === undefined) return false
  const val = v.value
  if (
    val !== null &&
    typeof val !== 'string' &&
    typeof val !== 'number' &&
    typeof val !== 'boolean'
  )
    return false
  if (v.unit !== undefined && typeof v.unit !== 'string') return false
  if (v.tone !== undefined && !validTones.includes(v.tone as Tone)) return false
  if (v.hintKey !== undefined && typeof v.hintKey !== 'string') return false
  return true
}

function isSuggestion(value: unknown): value is Suggestion {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const v = value as Record<string, unknown>
  if (v.verdict !== 'pass' && v.verdict !== 'fail') return false
  if (typeof v.reasonKey !== 'string') return false
  if (v.params !== undefined) {
    if (!v.params || typeof v.params !== 'object' || Array.isArray(v.params)) return false
    for (const p of Object.values(v.params as Record<string, unknown>)) {
      if (typeof p !== 'string' && typeof p !== 'number') return false
    }
  }
  return true
}

function isDetailLeaf(value: unknown): value is DetailLeaf {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
}

function hasValidDetails(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.values(value as Record<string, unknown>).every(isDetailLeaf)
}

function hasValidMetrics(value: unknown): boolean {
  if (value === undefined) return true
  return Array.isArray(value) && value.every(isMetric)
}

function hasValidSuggestion(value: unknown): value is Suggestion | undefined {
  return value === undefined || isSuggestion(value)
}

function isResult(value: unknown): value is TestResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const v = value as Record<string, unknown>
  if (typeof v.id !== 'string') return false
  if (typeof v.status !== 'string' || !validStatuses.includes(v.status as TestStatus)) return false
  if (typeof v.durationMs !== 'number') return false
  if (!hasValidDetails(v.details)) return false
  if (v.startedAt !== undefined && typeof v.startedAt !== 'number') return false
  if (v.finishedAt !== undefined && typeof v.finishedAt !== 'number') return false
  if (v.note !== undefined && typeof v.note !== 'string') return false
  if (v.activeMs !== undefined && typeof v.activeMs !== 'number') return false
  if (v.visits !== undefined && typeof v.visits !== 'number') return false
  if (!hasValidMetrics(v.metrics)) return false
  if (!hasValidSuggestion(v.suggestion)) return false
  return true
}

function loadInitial(): Record<string, TestResult> {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: Record<string, TestResult> = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (isResult(value) && value.id === key) {
        out[key] = value
      }
    }
    return out
  } catch (err) {
    console.debug('results: failed to load from sessionStorage', err)
    return {}
  }
}

const results = ref<Record<string, TestResult>>(loadInitial())

/**
 * Ids the tester actually interacted with (or that the module reported activity
 * for). Visiting a page is not an interaction: a test stays "Not started" until
 * this set contains its id. Ids are session-scoped on purpose — a reload is a
 * new session and the tester has not touched anything yet.
 */
const interacted = new Set<string>()

/**
 * The live-stream flag per module id; only a module that reports data is "live".
 * Kept as a ref so `isLive()` is reactive inside a `computed` (a plain Set write
 * is invisible to Vue).
 */
const liveIds = ref<Set<string>>(new Set())

const activeSince = new Map<string, number>()
let currentId: string | null = null

function persist(): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(results.value))
  } catch (err) {
    console.debug('results: failed to persist to sessionStorage', err)
  }
}

function ensure(id: string): TestResult {
  const existing = results.value[id]
  if (existing) return existing
  const created: TestResult = { id, status: 'pending', durationMs: 0, details: {} }
  results.value = { ...results.value, [id]: created }
  return results.value[id]!
}

/**
 * Start (or restart) the active-time clock for a module WITHOUT counting a visit.
 *
 * `enter` always increments `visits`, so it cannot be used when the same module
 * becomes usable again after a capability change: the tester never left the page.
 * This is the "same id, ok false -> true" leg of the TestPage watcher.
 */
export function resume(id: string): void {
  const now = Date.now()
  ensure(id)
  activeSince.set(id, now)
  currentId = id
}

/**
 * Open a module's page: start the active-time clock, but do NOT mark it as
 * started. Opening alone must not change a test's state on home or in the rail;
 * `markStarted` (from an interaction) or `setLive` (from module activity) does.
 */
export function enter(id: string): void {
  if (activeSince.has(id)) {
    leave(id)
  }
  const now = Date.now()
  ensure(id)
  const r = results.value[id]!
  const updated: TestResult = { ...r }
  if (updated.status === 'running' && updated.startedAt === undefined) {
    updated.startedAt = now
  }
  updated.visits = (updated.visits ?? 0) + 1
  results.value = { ...results.value, [id]: updated }
  activeSince.set(id, now)
  currentId = id
  persist()
}

/** The tester interacted with the module: it is now "In progress" (once). */
export function markStarted(id: string): void {
  // ensure() first: it creates the record when missing and always returns the
  // live object (a replaced record would otherwise be read stale).
  const r = ensure(id)
  if (interacted.has(id) || r.status !== 'pending') return
  interacted.add(id)
  const updated: TestResult = { ...r, status: 'running', startedAt: r.startedAt ?? Date.now() }
  results.value = { ...results.value, [id]: updated }
  persist()
}

/** A module reported live data (or stopped). Only live modules show "Live". */
export function setLive(id: string, live: boolean): void {
  const had = liveIds.value.has(id)
  if (live === had) return
  // new Set each time: Vue tracks the ref, not in-place Set mutations.
  const next = new Set(liveIds.value)
  if (live) {
    next.add(id)
    liveIds.value = next
    markStarted(id)
  } else {
    next.delete(id)
    liveIds.value = next
  }
}

export function isLive(id: string): boolean {
  return liveIds.value.has(id)
}

let leavingAll = false

export function leave(id: string): void {
  const since = activeSince.get(id)
  if (since === undefined) {
    if (!leavingAll && currentId === id) currentId = null
    return
  }
  const r = ensure(id)
  const delta = Date.now() - since
  const updated: TestResult = { ...r, activeMs: (r.activeMs ?? 0) + delta }
  results.value = { ...results.value, [id]: updated }
  activeSince.delete(id)
  if (!leavingAll && currentId === id) currentId = null
  persist()
}

export function leaveAll(): void {
  leavingAll = true
  try {
    for (const id of [...activeSince.keys()]) leave(id)
  } finally {
    leavingAll = false
  }
}

export function attachVisibilityTracking(): () => void {
  if (typeof document === 'undefined') return () => {}
  const handler = (): void => {
    if (document.hidden) {
      leaveAll()
    } else if (currentId) {
      resume(currentId)
    }
  }
  document.addEventListener('visibilitychange', handler)
  return () => document.removeEventListener('visibilitychange', handler)
}

export function activeTime(id: string): number {
  const r = results.value[id]
  const base = r?.activeMs ?? 0
  const since = activeSince.get(id)
  if (since !== undefined) return base + (Date.now() - since)
  return base
}

export function start(id: string): void {
  results.value = { ...results.value, [id]: { id, status: 'pending', durationMs: 0, details: {} } }
  enter(id)
  markStarted(id)
}

function finish(
  id: string,
  statusValue: TestStatus,
  details?: Record<string, DetailLeaf>,
  note?: string,
  metrics?: Metric[],
): void {
  const r = ensure(id)
  const at = activeTime(id)
  const updated: TestResult = { ...r }
  updated.startedAt ??= Date.now()
  updated.status = statusValue
  updated.finishedAt = Date.now()
  updated.durationMs = at
  if (details !== undefined) updated.details = details
  if (note !== undefined) updated.note = note
  if (metrics !== undefined) updated.metrics = metrics
  results.value = { ...results.value, [id]: updated }
  persist()
}

export function pass(
  id: string,
  details?: Record<string, DetailLeaf>,
  opts?: { metrics?: Metric[] },
): void {
  finish(id, 'passed', details, undefined, opts?.metrics)
}

export function fail(
  id: string,
  details?: Record<string, DetailLeaf>,
  note?: string,
  opts?: { metrics?: Metric[] },
): void {
  finish(id, 'failed', details, note, opts?.metrics)
}

export function skip(
  id: string,
  details?: Record<string, DetailLeaf>,
  opts?: { metrics?: Metric[] },
): void {
  finish(id, 'skipped', details, undefined, opts?.metrics)
}

export function reset(): void {
  results.value = {}
  activeSince.clear()
  interacted.clear()
  liveIds.value = new Set()
  currentId = null
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch (err) {
    console.debug('results: failed to clear sessionStorage', err)
  }
}

export function elapsed(id: string): number {
  return activeTime(id)
}

export function getResult(id: string): TestResult | undefined {
  return results.value[id]
}

export function getAllResults(): Record<string, TestResult> {
  return results.value
}

export function getStatus(id: string): TestStatus {
  return results.value[id]?.status ?? 'pending'
}

export function setMetrics(id: string, metrics: Metric[]): void {
  const keys = metrics.map((m) => m.key)
  const unique = new Set(keys).size === keys.length
  let toStore = metrics
  if (!unique) {
    if (import.meta.env.DEV) {
      throw new Error('setMetrics: metric keys must be unique')
    }
    const map = new Map<string, Metric>()
    for (const m of metrics) map.set(m.key, m)
    toStore = [...map.values()]
  }
  const r = ensure(id)
  results.value = { ...results.value, [id]: { ...r, metrics: toStore } }
  persist()
}

export function upsertMetric(id: string, metric: Metric): void {
  const r = ensure(id)
  const existing = r.metrics ?? []
  const idx = existing.findIndex((m) => m.key === metric.key)
  const next = [...existing]
  if (idx >= 0) next[idx] = metric
  else next.push(metric)
  results.value = { ...results.value, [id]: { ...r, metrics: next } }
  persist()
}

export function suggest(id: string, suggestion: Suggestion | null): void {
  const r = ensure(id)
  const updated: TestResult = { ...r }
  if (suggestion === null) {
    delete updated.suggestion
  } else {
    updated.suggestion = suggestion
  }
  results.value = { ...results.value, [id]: updated }
  persist()
}

export function concludedCount(): number {
  return Object.values(results.value).filter(
    (r) => r.status === 'passed' || r.status === 'failed' || r.status === 'skipped',
  ).length
}

export function progress(moduleIds: string[]): { done: number; total: number; ratio: number } {
  const done = moduleIds.filter((id) => {
    const s = results.value[id]?.status
    return s === 'passed' || s === 'failed' || s === 'skipped'
  }).length
  const total = moduleIds.length
  const ratio = total === 0 ? 0 : done / total
  return { done, total, ratio }
}

export function useResults(): { readonly value: Record<string, TestResult> } {
  return readonly(computed(() => results.value)) as unknown as {
    readonly value: Record<string, TestResult>
  }
}
