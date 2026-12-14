import { isDeviceProfile } from './deviceProfile'
import type { DetailLeaf, DeviceProfile } from './types'

const STATUS_TO_LETTER: Record<string, string> = {
  pending: 'p',
  running: 'r',
  passed: 'P',
  failed: 'F',
  skipped: 'S',
}
const LETTER_TO_STATUS: Record<string, string> = {
  p: 'pending',
  r: 'running',
  P: 'passed',
  F: 'failed',
  S: 'skipped',
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlDecode(str: string): Uint8Array {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4))
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function gzipString(input: string): Promise<string> {
  if (typeof CompressionStream === 'undefined') {
    return 'u.' + base64UrlEncode(new TextEncoder().encode(input))
  }
  const bytes = new TextEncoder().encode(input)
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))
  const buf = await new Response(stream).arrayBuffer()
  return base64UrlEncode(new Uint8Array(buf))
}

async function gunzipString(payload: string): Promise<string> {
  if (payload.startsWith('u.')) {
    return new TextDecoder().decode(base64UrlDecode(payload.slice(2)))
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('bad')
  }
  try {
    const bytes = new Uint8Array(base64UrlDecode(payload))
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    const buf = await new Response(stream).arrayBuffer()
    return new TextDecoder().decode(buf)
  } catch {
    throw new Error('bad')
  }
}

function stripEnv(env: unknown): unknown {
  if (env === null || typeof env !== 'object' || Array.isArray(env)) return env
  const e = { ...(env as Record<string, unknown>) }
  delete e.languages
  return e
}

import type { EnvironmentInfo } from './environment'
import type { HealthScore } from './score'
import type { MetricValue, TestResult, TestStatus, Tone } from './types'
import type { ReportV2 } from './report'
import { getTestModules } from './registry'

const VALID_STATUSES: readonly TestStatus[] = ['pending', 'running', 'passed', 'failed', 'skipped']

function isStringRecord(
  value: Record<string, unknown>,
): value is Record<string, unknown> & { name: string; version: string } {
  return typeof value.name === 'string' && typeof value.version === 'string'
}

function validateScreen(value: unknown): EnvironmentInfo['screen'] {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error('env')
  const s = value as Record<string, unknown>
  if (
    typeof s.width !== 'number' ||
    typeof s.height !== 'number' ||
    typeof s.dpr !== 'number' ||
    typeof s.colorDepth !== 'number'
  )
    throw new Error('env')
  return { width: s.width, height: s.height, dpr: s.dpr, colorDepth: s.colorDepth }
}

function validateEnvironment(value: unknown): EnvironmentInfo | null {
  if (value === null) return null
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('env')
  const v = value as Record<string, unknown>
  if (typeof v.browser !== 'object' || v.browser === null || Array.isArray(v.browser))
    throw new Error('env')
  const b = v.browser as Record<string, unknown>
  if (!isStringRecord(b)) throw new Error('env')
  if (typeof v.os !== 'object' || v.os === null || Array.isArray(v.os)) throw new Error('env')
  const o = v.os as Record<string, unknown>
  if (!isStringRecord(o)) throw new Error('env')
  if (typeof v.platform !== 'string') throw new Error('env')
  if (typeof v.mobile !== 'boolean') throw new Error('env')
  if (typeof v.secureContext !== 'boolean') throw new Error('env')
  if (v.cores !== null && typeof v.cores !== 'number') throw new Error('env')
  if (v.memoryGb !== null && typeof v.memoryGb !== 'number') throw new Error('env')
  const screen = validateScreen(v.screen)
  if (typeof v.touchPoints !== 'number') throw new Error('env')
  if (typeof v.timeZone !== 'string') throw new Error('env')
  return {
    browser: { name: b.name, version: b.version },
    os: { name: o.name, version: o.version },
    platform: v.platform,
    mobile: v.mobile,
    secureContext: v.secureContext,
    cores: v.cores === null ? null : (v.cores as number),
    memoryGb: v.memoryGb === null ? null : (v.memoryGb as number),
    screen,
    touchPoints: v.touchPoints,
    languages: [],
    timeZone: v.timeZone,
  }
}

function validateScore(value: unknown): HealthScore {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('score')
  const v = value as Record<string, unknown>
  if (v.score !== null && typeof v.score !== 'number') throw new Error('score')
  const grades = ['A', 'B', 'C', 'D', 'F', null]
  if (!grades.includes(v.grade as string | null)) throw new Error('score')
  if (typeof v.passed !== 'number') throw new Error('score')
  if (typeof v.failed !== 'number') throw new Error('score')
  if (typeof v.skipped !== 'number') throw new Error('score')
  if (typeof v.untested !== 'number') throw new Error('score')
  if (typeof v.total !== 'number') throw new Error('score')
  return {
    score: v.score === null ? null : (v.score as number),
    grade: v.grade as HealthScore['grade'],
    passed: v.passed,
    failed: v.failed,
    skipped: v.skipped,
    untested: v.untested,
    total: v.total,
  }
}

function validateMetricTuple(
  value: unknown,
  id: string,
): { key: string; labelKey: string; value: MetricValue; unit?: string; tone?: string } {
  if (!Array.isArray(value)) throw new Error('metric')
  if (value.length < 2 || value.length > 4) throw new Error('metric')
  const [key, val, unit, tone] = value
  if (typeof key !== 'string') throw new Error('metric')
  if (
    val !== null &&
    typeof val !== 'string' &&
    typeof val !== 'number' &&
    typeof val !== 'boolean'
  )
    throw new Error('metric')
  const out: { key: string; labelKey: string; value: MetricValue; unit?: string; tone?: string } = {
    key,
    labelKey: `tests.${id}.metrics.${key}`,
    value: val as MetricValue,
  }
  if (unit !== null && unit !== undefined) {
    if (typeof unit !== 'string') throw new Error('metric')
    out.unit = unit
  }
  if (tone !== null && tone !== undefined) {
    if (typeof tone !== 'string') throw new Error('metric')
    out.tone = tone
  }
  return out
}

/**
 * A per-key whitelist for the share payload: only number / string / boolean
 * leaves, strings capped, and a hard cap on the encoded size of one result's
 * details. Anything else is dropped rather than shipped.
 */
const DETAIL_KEY_RE = /^[A-Za-z][A-Za-z0-9_.-]{0,47}$/
const MAX_DETAIL_STRING = 120
const MAX_DETAIL_STRING_BYTES = 240
const MAX_DETAIL_ENTRIES = 24
const MAX_DETAIL_TOTAL_CHARS = 600

function isLeaf(value: unknown): value is DetailLeaf {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
}

function encodeDetailValue(value: DetailLeaf): DetailLeaf | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'boolean') return value
  if (value.length > MAX_DETAIL_STRING) return null
  if (new TextEncoder().encode(value).length > MAX_DETAIL_STRING_BYTES) return null
  return value
}

/** Whitelist + bound one result's details for the share payload (null = drop). */
function packDetails(details: unknown): Record<string, DetailLeaf> | null {
  if (details === null || typeof details !== 'object' || Array.isArray(details)) return null
  const out: Record<string, DetailLeaf> = {}
  let total = 0
  let count = 0
  for (const [key, raw] of Object.entries(details as Record<string, unknown>)) {
    if (count >= MAX_DETAIL_ENTRIES) break
    if (!DETAIL_KEY_RE.test(key)) continue
    if (!isLeaf(raw)) continue
    const value = encodeDetailValue(raw)
    if (value === null) continue
    total += key.length + String(value).length
    if (total > MAX_DETAIL_TOTAL_CHARS) break
    out[key] = value
    count += 1
  }
  return count > 0 ? out : null
}

function assertValidLeaf(key: string, leaf: DetailLeaf): void {
  if (!DETAIL_KEY_RE.test(key)) throw new Error('details')
  if (typeof leaf === 'number' && !Number.isFinite(leaf)) throw new Error('details')
  if (typeof leaf === 'string') {
    if (leaf.length > MAX_DETAIL_STRING) throw new Error('details')
    if (new TextEncoder().encode(leaf).length > MAX_DETAIL_STRING_BYTES)
      throw new Error('details')
  }
}

function validateDetails(value: unknown): Record<string, DetailLeaf> {
  if (value === undefined || value === null) return {}
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('details')
  const raw = value as Record<string, unknown>
  const out: Record<string, DetailLeaf> = {}
  let total = 0
  let count = 0
  for (const [key, leaf] of Object.entries(raw)) {
    if (count >= MAX_DETAIL_ENTRIES) break
    if (!isLeaf(leaf)) throw new Error('details')
    assertValidLeaf(key, leaf)
    total += key.length + String(leaf).length
    if (total > MAX_DETAIL_TOTAL_CHARS) throw new Error('details')
    out[key] = leaf
    count += 1
  }
  return out
}

export async function encodeShare(report: ReportV2): Promise<string> {
  const compact = {
    schema: report.schema,
    appVersion: report.appVersion,
    createdAt: report.createdAt,
    // M1: the link carries the profile, so it renders with the same check.
    ...(report.profile ? { profile: report.profile } : {}),
    environment: stripEnv(report.environment),
    score: report.score,
    results: report.results.map((r) => {
      const details = packDetails(r.details)
      return {
        id: r.id,
        s: STATUS_TO_LETTER[r.status] ?? 'p',
        a: Math.round((r.activeMs ?? 0) / 100) * 100,
        m: (r.metrics ?? []).map((m) => [m.key, m.value, m.unit ?? null, m.tone ?? null]),
        ...(details ? { d: details } : {}),
      }
    }),
  }
  const json = JSON.stringify(compact)
  return gzipString(json)
}

function knownModuleIds(): Set<string> {
  return new Set(
    (['desktop', 'phone', 'tablet'] as const).flatMap((profile) =>
      getTestModules(profile).map((m) => m.id),
    ),
  )
}

function decodeResult(
  item: unknown,
  knownIds: Set<string>,
): (TestResult & { titleKey: string }) | null {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) throw new Error('result')
  const r = item as Record<string, unknown>
  if (typeof r.id !== 'string') throw new Error('result')
  if (typeof r.s !== 'string' || !(r.s in LETTER_TO_STATUS)) throw new Error('result')
  if (typeof r.a !== 'number') throw new Error('result')
  const status = LETTER_TO_STATUS[r.s] as TestStatus
  if (!VALID_STATUSES.includes(status)) throw new Error('result')
  if (!knownIds.has(r.id)) return null
  const activeMs = r.a
  const metricsRaw = r.m
  if (metricsRaw !== undefined && !Array.isArray(metricsRaw)) throw new Error('result')
  const id = r.id
  const metrics = (metricsRaw as unknown[] | undefined)?.map((t) => {
    const mt = validateMetricTuple(t, id)
    return {
      key: mt.key,
      labelKey: mt.labelKey,
      value: mt.value,
      ...(mt.unit !== undefined ? { unit: mt.unit } : {}),
      ...(mt.tone !== undefined ? { tone: mt.tone as Tone } : {}),
    }
  })
  const out: TestResult & { titleKey: string } = {
    id,
    status,
    durationMs: activeMs,
    details: validateDetails(r.d),
    activeMs,
    titleKey: `tests.${id}.title`,
  }
  if (metrics) out.metrics = metrics
  return out
}

export async function decodeShare(payload: string): Promise<ReportV2 | null> {
  try {
    const json = await gunzipString(payload)
    const parsed: unknown = JSON.parse(json)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
    const p = parsed as Record<string, unknown>
    if (p.schema !== 2) return null
    if (typeof p.appVersion !== 'string') return null
    if (typeof p.createdAt !== 'string') return null
    // M1: an old link without a profile reads as desktop.
    const profile: DeviceProfile = isDeviceProfile(p.profile) ? p.profile : 'desktop'
    const environment = validateEnvironment(p.environment)
    const score = validateScore(p.score)
    if (!Array.isArray(p.results)) return null
    // Only registered module ids and known statuses survive: a hand-crafted or
    // corrupted payload must not conjure cards for tests that do not exist.
    // M1: a shared report may come from any profile, so every registered id is
    // known — the profile decides what the report shows, not the decoder.
    const knownIds = knownModuleIds()
    const results: Array<TestResult & { titleKey: string }> = []
    for (const item of p.results) {
      const out = decodeResult(item, knownIds)
      if (out) results.push(out)
    }
    return {
      schema: 2,
      profile,
      appVersion: p.appVersion,
      createdAt: p.createdAt,
      environment,
      score,
      results,
    }
  } catch {
    return null
  }
}

/**
 * The absolute URL of a shared report.
 *
 * `base` is import.meta.env.BASE_URL: "/" for the default build and the
 * BASE_PATH ("/pc-test-online/") for the GitHub Pages build, so a copied link
 * opens under the same sub-path the app was served from.
 */
export function shareUrl(
  payload: string,
  origin = typeof location !== 'undefined' ? location.origin : '',
  base = import.meta.env.BASE_URL,
): string {
  return `${origin}${base}report#r=${payload}`
}
