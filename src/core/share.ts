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
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!)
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

function concatChunks(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((n, c) => n + c.length, 0)
  const out = new Uint8Array(total)
  let off = 0
  for (const c of chunks) {
    out.set(c, off)
    off += c.length
  }
  return out
}

async function gzipString(input: string): Promise<string> {
  if (typeof CompressionStream === 'undefined') {
    return 'u.' + base64UrlEncode(new TextEncoder().encode(input))
  }
  const cs = new CompressionStream('gzip')
  const writer = cs.writable.getWriter()
  writer.write(new TextEncoder().encode(input) as BufferSource)
  writer.close()
  const reader = cs.readable.getReader()
  const chunks: Uint8Array[] = []
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) chunks.push(value)
  }
  return base64UrlEncode(concatChunks(chunks))
}

async function gunzipString(payload: string): Promise<string> {
  try {
    if (payload.startsWith('u.')) {
      return new TextDecoder().decode(base64UrlDecode(payload.slice(2)))
    }
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('no decompression')
    }
    const ds = new DecompressionStream('gzip')
    const writer = ds.writable.getWriter()
    try {
      await writer.write(base64UrlDecode(payload) as BufferSource)
      await writer.close()
    } catch {
      throw new Error('bad')
    }
    const reader = ds.readable.getReader()
    const chunks: Uint8Array[] = []
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (value) chunks.push(value)
      }
    } catch {
      throw new Error('bad')
    }
    return new TextDecoder().decode(concatChunks(chunks))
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
import type { MetricValue, TestResult, Tone } from './types'
import type { ReportV2 } from './report'

function validateEnvironment(value: unknown): EnvironmentInfo | null {
  if (value === null) return null
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('env')
  const v = value as Record<string, unknown>
  if (typeof v.browser !== 'object' || v.browser === null || Array.isArray(v.browser)) throw new Error('env')
  const b = v.browser as Record<string, unknown>
  if (typeof b.name !== 'string' || typeof b.version !== 'string') throw new Error('env')
  if (typeof v.os !== 'object' || v.os === null || Array.isArray(v.os)) throw new Error('env')
  const o = v.os as Record<string, unknown>
  if (typeof o.name !== 'string' || typeof o.version !== 'string') throw new Error('env')
  if (typeof v.platform !== 'string') throw new Error('env')
  if (typeof v.mobile !== 'boolean') throw new Error('env')
  if (typeof v.secureContext !== 'boolean') throw new Error('env')
  if (v.cores !== null && typeof v.cores !== 'number') throw new Error('env')
  if (v.memoryGb !== null && typeof v.memoryGb !== 'number') throw new Error('env')
  if (typeof v.screen !== 'object' || v.screen === null || Array.isArray(v.screen)) throw new Error('env')
  const s = v.screen as Record<string, unknown>
  if (typeof s.width !== 'number' || typeof s.height !== 'number' || typeof s.dpr !== 'number' || typeof s.colorDepth !== 'number') throw new Error('env')
  if (typeof v.touchPoints !== 'number') throw new Error('env')
  if (typeof v.timeZone !== 'string') throw new Error('env')
  return {
    browser: { name: b.name, version: b.version },
    os: { name: o.name, version: o.version },
    platform: v.platform,
    mobile: v.mobile,
    secureContext: v.secureContext,
    cores: v.cores as number | null,
    memoryGb: v.memoryGb as number | null,
    screen: { width: s.width, height: s.height, dpr: s.dpr, colorDepth: s.colorDepth },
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
    score: v.score as number | null,
    grade: v.grade as HealthScore['grade'],
    passed: v.passed,
    failed: v.failed,
    skipped: v.skipped,
    untested: v.untested,
    total: v.total,
  }
}

function validateMetricTuple(value: unknown, id: string): { key: string; labelKey: string; value: MetricValue; unit?: string; tone?: string } {
  if (!Array.isArray(value)) throw new Error('metric')
  if (value.length < 2 || value.length > 4) throw new Error('metric')
  const [key, val, unit, tone] = value
  if (typeof key !== 'string') throw new Error('metric')
  if (val !== null && typeof val !== 'string' && typeof val !== 'number' && typeof val !== 'boolean') throw new Error('metric')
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

export async function encodeShare(report: ReportV2): Promise<string> {
  const compact = {
    schema: report.schema,
    appVersion: report.appVersion,
    createdAt: report.createdAt,
    environment: stripEnv(report.environment),
    score: report.score,
    results: report.results.map((r) => ({
      id: r.id,
      s: STATUS_TO_LETTER[r.status] ?? 'p',
      a: Math.round(((r.activeMs ?? 0) as number) / 100) * 100,
      m: (r.metrics ?? []).map((m) => [m.key, m.value, m.unit ?? null, m.tone ?? null]),
    })),
  }
  const json = JSON.stringify(compact)
  return gzipString(json)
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
    const environment = validateEnvironment(p.environment)
    const score = validateScore(p.score)
    if (!Array.isArray(p.results)) return null
    const results: Array<TestResult & { titleKey: string }> = p.results.map((item) => {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) throw new Error('result')
      const r = item as Record<string, unknown>
      if (typeof r.id !== 'string') throw new Error('result')
      if (typeof r.s !== 'string' || !(r.s in LETTER_TO_STATUS)) throw new Error('result')
      if (typeof r.a !== 'number') throw new Error('result')
      const status = LETTER_TO_STATUS[r.s] as TestResult['status']
      const activeMs = r.a
      const metricsRaw = r.m
      if (metricsRaw !== undefined && !Array.isArray(metricsRaw)) throw new Error('result')
      const metrics = (metricsRaw as unknown[] | undefined)?.map((t) => {
        const mt = validateMetricTuple(t, r.id as string)
        return {
          key: mt.key,
          labelKey: mt.labelKey,
          value: mt.value,
          ...(mt.unit !== undefined ? { unit: mt.unit } : {}),
          ...(mt.tone !== undefined ? { tone: mt.tone as Tone } : {}),
        }
      })
      const out: TestResult & { titleKey: string } = {
        id: r.id,
        status,
        durationMs: activeMs,
        details: {},
        activeMs,
        titleKey: `tests.${r.id as string}.title`,
      }
      if (metrics) out.metrics = metrics as TestResult['metrics']
      return out
    })
    return {
      schema: 2,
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

export function shareUrl(payload: string, origin = (typeof location !== 'undefined' ? location.origin : '')): string {
  return `${origin}/report#r=${payload}`
}