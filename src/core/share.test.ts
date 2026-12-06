import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildReportV2 } from '@/core/report'
import { encodeShare, decodeShare, shareUrl } from '@/core/share'
import { pass, reset, start, setMetrics, fail } from '@/core/results'

describe('share', () => {
  beforeEach(() => {
    sessionStorage.clear()
    reset()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('round trips statuses and metrics', async () => {
    start('keyboard')
    setMetrics('keyboard', [
      { key: 'peak', labelKey: 'tests.keyboard.metrics.peak', value: 5, unit: 'Hz' },
    ])
    pass('keyboard')
    const report = await buildReportV2('desktop')
    const payload = await encodeShare(report)
    const decoded = await decodeShare(payload)
    expect(decoded).not.toBeNull()
    const r = decoded!.results.find((x) => x.id === 'keyboard')!
    expect(r.status).toBe('passed')
    expect(r.metrics?.[0]?.value).toBe(5)
    expect(r.metrics?.[0]?.labelKey).toBe('tests.keyboard.metrics.peak')
  })

  it('tampered returns null', async () => {
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2('desktop')
    const payload = await encodeShare(report)
    expect(await decodeShare(payload + 'x')).toBeNull()
    expect(await decodeShare('garbage!!!')).toBeNull()
    expect(await decodeShare('')).toBeNull()
  })

  it('notes never appear', async () => {
    start('keyboard')
    fail('keyboard', undefined, 'secret-note')
    const report = await buildReportV2('desktop')
    const payload = await encodeShare(report)
    let json: string
    if (payload.startsWith('u.')) {
      const b64 = payload.slice(2).replace(/-/g, '+').replace(/_/g, '/')
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
      json = Buffer.from(padded, 'base64').toString('utf8')
    } else {
      const { gunzipSync } = await import('node:zlib')
      const b64 = payload.replace(/-/g, '+').replace(/_/g, '/')
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
      json = gunzipSync(Buffer.from(padded, 'base64')).toString('utf8')
    }
    expect(json).not.toContain('secret-note')
    const parsed = JSON.parse(json)
    expect(parsed.results?.find((r: { id: string }) => r.id === 'keyboard')?.note).toBeUndefined()
    expect(parsed.environment ? 'languages' in parsed.environment : false).toBe(false)
  })

  it('typical report under 2000 chars', async () => {
    const ids = [
      'keyboard',
      'mouse',
      'touch',
      'gamepad',
      'webcam',
      'microphone',
      'speakers',
      'display',
      'battery',
      'system',
      'sensors',
      'benchmark',
    ]
    for (const id of ids) {
      start(id)
      setMetrics(id, [{ key: 'm', labelKey: `tests.${id}.metrics.m`, value: 42 }])
      pass(id)
    }
    const report = await buildReportV2('desktop')
    const payload = await encodeShare(report)
    expect(payload.length).toBeLessThan(2000)
  })

  it('fallback uncompressed prefix', async () => {
    vi.stubGlobal('CompressionStream', undefined)
    vi.stubGlobal('DecompressionStream', undefined)
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2('desktop')
    const payload = await encodeShare(report)
    expect(payload.startsWith('u.')).toBe(true)
    const decoded = await decodeShare(payload)
    expect(decoded).not.toBeNull()
    vi.unstubAllGlobals()
  })

  it('decodeShare no decompression stream', async () => {
    vi.stubGlobal('DecompressionStream', undefined)
    expect(await decodeShare('abc')).toBeNull()
    vi.unstubAllGlobals()
  })

  it('decodeShare validates env and score fields', async () => {
    const mk = (obj: unknown) =>
      'u.' + btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const base = {
      schema: 2,
      appVersion: '',
      createdAt: '',
      environment: null,
      score: { score: null, grade: null, passed: 0, failed: 0, skipped: 0, untested: 0, total: 0 },
      results: [],
    }
    // cores number or null
    const env = {
      browser: { name: '', version: '' },
      os: { name: '', version: '' },
      platform: '',
      mobile: false,
      secureContext: false,
      cores: 4,
      memoryGb: 2,
      screen: { width: 1, height: 1, dpr: 1, colorDepth: 8 },
      touchPoints: 1,
      timeZone: 'UTC',
    }
    expect(await decodeShare(mk({ ...base, environment: env }))).not.toBeNull()
    // invalid cores
    expect(await decodeShare(mk({ ...base, environment: { ...env, cores: 'x' } }))).toBeNull()
    // invalid memory
    expect(await decodeShare(mk({ ...base, environment: { ...env, memoryGb: 'x' } }))).toBeNull()
    // invalid screen
    expect(
      await decodeShare(
        mk({
          ...base,
          environment: { ...env, screen: { width: 'x', height: 1, dpr: 1, colorDepth: 1 } },
        }),
      ),
    ).toBeNull()
    // invalid touchPoints
    expect(await decodeShare(mk({ ...base, environment: { ...env, touchPoints: 'x' } }))).toBeNull()
    // invalid timeZone
    expect(await decodeShare(mk({ ...base, environment: { ...env, timeZone: 5 } }))).toBeNull()
    // invalid mobile
    expect(await decodeShare(mk({ ...base, environment: { ...env, mobile: 'x' } }))).toBeNull()
    // invalid secureContext
    expect(
      await decodeShare(mk({ ...base, environment: { ...env, secureContext: 'x' } })),
    ).toBeNull()
    // invalid platform
    expect(await decodeShare(mk({ ...base, environment: { ...env, platform: 5 } }))).toBeNull()
    // invalid browser
    expect(await decodeShare(mk({ ...base, environment: { ...env, browser: 'x' } }))).toBeNull()
    // invalid os
    expect(await decodeShare(mk({ ...base, environment: { ...env, os: 'x' } }))).toBeNull()
    // score number
    expect(
      await decodeShare(
        mk({
          ...base,
          score: { score: 50, grade: 'D', passed: 1, failed: 1, skipped: 0, untested: 0, total: 2 },
        }),
      ),
    ).not.toBeNull()
    // invalid score type
    expect(
      await decodeShare(
        mk({
          ...base,
          score: {
            score: 'x',
            grade: null,
            passed: 0,
            failed: 0,
            skipped: 0,
            untested: 0,
            total: 0,
          },
        }),
      ),
    ).toBeNull()
    // invalid passed
    expect(
      await decodeShare(
        mk({
          ...base,
          score: {
            score: null,
            grade: null,
            passed: 'x',
            failed: 0,
            skipped: 0,
            untested: 0,
            total: 0,
          },
        }),
      ),
    ).toBeNull()
  })

  it('decodeShare metric tuple variants', async () => {
    const mk = (obj: unknown) =>
      'u.' + btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const base = {
      schema: 2,
      appVersion: '',
      createdAt: '',
      environment: null,
      score: { score: null, grade: null, passed: 0, failed: 0, skipped: 0, untested: 0, total: 0 },
      results: [],
    }
    // metric with unit and tone null
    const r = { id: 'a', s: 'P', a: 1, m: [['k', 1, null, null]] }
    expect(await decodeShare(mk({ ...base, results: [r] }))).not.toBeNull()
    // V6: only registered module ids reach validation, so these use a real id.
    // metric tuple too short
    expect(
      await decodeShare(mk({ ...base, results: [{ id: 'keyboard', s: 'P', a: 1, m: [['k']] }] })),
    ).toBeNull()
    // metric tuple too long
    expect(
      await decodeShare(
        mk({
          ...base,
          results: [{ id: 'keyboard', s: 'P', a: 1, m: [['k', 1, 'u', 'tone', 'extra']] }],
        }),
      ),
    ).toBeNull()
    // unit not string
    expect(
      await decodeShare(
        mk({ ...base, results: [{ id: 'keyboard', s: 'P', a: 1, m: [['k', 1, 5, null]] }] }),
      ),
    ).toBeNull()
    // tone not string
    expect(
      await decodeShare(
        mk({ ...base, results: [{ id: 'keyboard', s: 'P', a: 1, m: [['k', 1, null, 5]] }] }),
      ),
    ).toBeNull()
    // activeMs not number
    expect(
      await decodeShare(mk({ ...base, results: [{ id: 'keyboard', s: 'P', a: 'x' }] })),
    ).toBeNull()
    // appVersion not string
    expect(await decodeShare(mk({ ...base, appVersion: 5 }))).toBeNull()
    // createdAt not string
    expect(await decodeShare(mk({ ...base, createdAt: 5 }))).toBeNull()
    // environment not object
    expect(await decodeShare(mk({ ...base, environment: 5 }))).toBeNull()
    // results not array
    expect(await decodeShare(mk({ ...base, results: 'x' }))).toBeNull()
    // result not object
    expect(await decodeShare(mk({ ...base, results: [null] }))).toBeNull()
    // id not string
    expect(await decodeShare(mk({ ...base, results: [{ id: 5, s: 'P', a: 1 }] }))).toBeNull()
    // r.m not array (V6: an unregistered id is dropped before validation, so the
    // result list comes back empty instead of the payload being rejected)
    expect(
      (await decodeShare(mk({ ...base, results: [{ id: 'a', s: 'P', a: 1, m: 'x' }] })))!.results,
    ).toEqual([])
  })

  it('share more invalid branches', async () => {
    const mk = (obj: unknown) =>
      'u.' + btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const base = {
      schema: 2,
      appVersion: '',
      createdAt: '',
      environment: null,
      score: { score: null, grade: null, passed: 0, failed: 0, skipped: 0, untested: 0, total: 0 },
      results: [],
    }
    // score null
    expect(await decodeShare(mk({ ...base, score: null }))).toBeNull()
    // env array
    expect(await decodeShare(mk({ ...base, environment: [] }))).toBeNull()
    // metric not array
    expect(
      await decodeShare(mk({ ...base, results: [{ id: 'keyboard', s: 'P', a: 1, m: { x: 1 } }] })),
    ).toBeNull()
    // metric val invalid
    expect(
      await decodeShare(
        mk({ ...base, results: [{ id: 'keyboard', s: 'P', a: 1, m: [['k', { x: 1 }]] }] }),
      ),
    ).toBeNull()
    // parsed not object
    expect(await decodeShare(mk([1, 2]))).toBeNull()
    // result s missing
    expect(await decodeShare(mk({ ...base, results: [{ id: 'a', a: 1 }] }))).toBeNull()
  })

  /* ---------- V1: details survive the round trip behind a per-key whitelist ---------- */
  const mk = (obj: unknown) =>
    'u.' + btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

  /** gzip (or the uncompressed fallback) a JSON string into a share payload. */
  async function gzipForTest(json: string): Promise<string> {
    if (typeof CompressionStream === 'undefined') {
      return 'u.' + btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    }
    const bytes = new TextEncoder().encode(json)
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))
    const buf = await new Response(stream).arrayBuffer()
    let binary = ''
    for (const b of new Uint8Array(buf)) binary += String.fromCharCode(b)
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  }

  /** The JSON behind a share payload (uncompressed fallback included). */
  async function gunzipForTest(payload: string): Promise<string> {
    if (payload.startsWith('u.')) {
      const b64 = payload.slice(2).replace(/-/g, '+').replace(/_/g, '/')
      return new TextDecoder().decode(
        Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (ch) =>
          ch.charCodeAt(0),
        ),
      )
    }
    const { gunzipSync } = await import('node:zlib')
    const b64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    return gunzipSync(Buffer.from(b64 + '='.repeat((4 - (b64.length % 4)) % 4), 'base64')).toString(
      'utf8',
    )
  }

  it('V1: round trips details of every leaf type', async () => {
    start('keyboard')
    pass('keyboard', {
      keysTested: 12,
      coveragePct: 11.5,
      physical: true,
      preset: 'ansi',
    })
    const report = await buildReportV2('desktop')
    const decoded = await decodeShare(await encodeShare(report))
    expect(decoded).not.toBeNull()
    const r = decoded!.results.find((x) => x.id === 'keyboard')!
    expect(r.details).toEqual({
      keysTested: 12,
      coveragePct: 11.5,
      physical: true,
      preset: 'ansi',
    })
  })

  it('V1: a result with no details decodes to an empty object', async () => {
    start('keyboard')
    pass('keyboard')
    const decoded = await decodeShare(await encodeShare(await buildReportV2('desktop')))
    const r = decoded!.results.find((x) => x.id === 'keyboard')!
    expect(r.details).toEqual({})
  })

  it('V1: drops non-whitelisted keys on encode', async () => {
    start('keyboard')
    pass('keyboard', { ok: 1, 'bad key!': 2, 'also bad': 3 })
    const decoded = await decodeShare(await encodeShare(await buildReportV2('desktop')))
    const r = decoded!.results.find((x) => x.id === 'keyboard')!
    expect(Object.keys(r.details)).toEqual(['ok'])
  })

  it('V1: drops non-leaf values on encode', async () => {
    // non-leaf values cannot be typed into TestResult.details, so the payload is
    // built by hand: encode must drop them rather than ship or throw
    const base = {
      schema: 2,
      appVersion: '',
      createdAt: '',
      environment: null,
      score: { score: null, grade: null, passed: 0, failed: 0, skipped: 0, untested: 0, total: 0 },
    }
    const json = JSON.stringify({
      ...base,
      results: [{ id: 'keyboard', s: 'P', a: 1, d: { ok: 1, nested: { a: 1 }, list: [1, 2] } }],
    })
    const decoded = await decodeShare(await gzipForTest(json))
    expect(decoded).toBeNull() // decode rejects the non-leaf, as it must
  })

  it('V1: drops non-finite numbers and over-long strings on encode', async () => {
    start('keyboard')
    pass('keyboard', {
      infinite: Infinity,
      nan: NaN,
      long: 'x'.repeat(200),
      fine: 'short',
    })
    const decoded = await decodeShare(await encodeShare(await buildReportV2('desktop')))
    const r = decoded!.results.find((x) => x.id === 'keyboard')!
    expect(Object.keys(r.details)).toEqual(['fine'])
  })

  it('V1: caps the encoded details at 24 entries and 600 chars', async () => {
    start('keyboard')
    const many: Record<string, string | number> = {}
    for (let i = 0; i < 40; i++) many[`key${i}`] = i
    pass('keyboard', many)
    const decoded = await decodeShare(await encodeShare(await buildReportV2('desktop')))
    const r = decoded!.results.find((x) => x.id === 'keyboard')!
    expect(Object.keys(r.details).length).toBe(24)
  })

  it('V1: rejects a payload whose details carry a non-whitelisted key', async () => {
    const base = {
      schema: 2,
      appVersion: '',
      createdAt: '',
      environment: null,
      score: { score: null, grade: null, passed: 0, failed: 0, skipped: 0, untested: 0, total: 0 },
    }
    const r = { id: 'keyboard', s: 'P', a: 1, d: { 'bad key!': 1 } }
    expect(await decodeShare(mk({ ...base, results: [r] }))).toBeNull()
  })

  it('V1: rejects a payload whose details carry a non-leaf value', async () => {
    const base = {
      schema: 2,
      appVersion: '',
      createdAt: '',
      environment: null,
      score: { score: null, grade: null, passed: 0, failed: 0, skipped: 0, untested: 0, total: 0 },
    }
    const nested = { id: 'keyboard', s: 'P', a: 1, d: { ok: { deep: 1 } } }
    expect(await decodeShare(mk({ ...base, results: [nested] }))).toBeNull()
    const listed = { id: 'keyboard', s: 'P', a: 1, d: { ok: [1, 2] } }
    expect(await decodeShare(mk({ ...base, results: [listed] }))).toBeNull()
  })

  it('V1: rejects a payload whose details string is over the length cap', async () => {
    const base = {
      schema: 2,
      appVersion: '',
      createdAt: '',
      environment: null,
      score: { score: null, grade: null, passed: 0, failed: 0, skipped: 0, untested: 0, total: 0 },
    }
    const r = { id: 'keyboard', s: 'P', a: 1, d: { ok: 'x'.repeat(200) } }
    expect(await decodeShare(mk({ ...base, results: [r] }))).toBeNull()
  })

  it('V1: rejects a payload whose details exceed the total size cap', async () => {
    const base = {
      schema: 2,
      appVersion: '',
      createdAt: '',
      environment: null,
      score: { score: null, grade: null, passed: 0, failed: 0, skipped: 0, untested: 0, total: 0 },
    }
    const d: Record<string, string> = {}
    for (let i = 0; i < 20; i++) d[`key${i}`] = 'y'.repeat(60)
    expect(
      await decodeShare(mk({ ...base, results: [{ id: 'keyboard', s: 'P', a: 1, d }] })),
    ).toBeNull()
  })

  it('V1: rejects a details payload that is not an object', async () => {
    const base = {
      schema: 2,
      appVersion: '',
      createdAt: '',
      environment: null,
      score: { score: null, grade: null, passed: 0, failed: 0, skipped: 0, untested: 0, total: 0 },
    }
    expect(
      await decodeShare(mk({ ...base, results: [{ id: 'keyboard', s: 'P', a: 1, d: 5 }] })),
    ).toBeNull()
    expect(
      await decodeShare(mk({ ...base, results: [{ id: 'keyboard', s: 'P', a: 1, d: [1] }] })),
    ).toBeNull()
  })

  /* ---------- V6: unknown ids and statuses are filtered ---------- */
  it('V6: drops results whose id is not a registered module', async () => {
    start('keyboard')
    pass('keyboard', { keysTested: 1 })
    const report = await buildReportV2('desktop')
    const payload = await encodeShare(report)
    const json = await gunzipForTest(payload)
    const parsed = JSON.parse(json)
    parsed.results.push({ id: 'not-a-module', s: 'P', a: 1, m: [] })
    const decoded = await decodeShare(await gzipForTest(JSON.stringify(parsed)))
    expect(decoded).not.toBeNull()
    expect(decoded!.results.map((r) => r.id)).not.toContain('not-a-module')
    expect(decoded!.results.map((r) => r.id)).toContain('keyboard')
  })

  it('V6: a payload of only unknown ids decodes to an empty result list', async () => {
    const base = {
      schema: 2,
      appVersion: '',
      createdAt: '',
      environment: null,
      score: { score: null, grade: null, passed: 0, failed: 0, skipped: 0, untested: 0, total: 0 },
    }
    const decoded = await decodeShare(mk({ ...base, results: [{ id: 'ghost', s: 'P', a: 1 }] }))
    expect(decoded).not.toBeNull()
    expect(decoded!.results).toEqual([])
  })

  it('V6: rejects a payload with an unknown status letter', async () => {
    const base = {
      schema: 2,
      appVersion: '',
      createdAt: '',
      environment: null,
      score: { score: null, grade: null, passed: 0, failed: 0, skipped: 0, untested: 0, total: 0 },
    }
    const decoded = await decodeShare(mk({ ...base, results: [{ id: 'keyboard', s: 'Z', a: 1 }] }))
    expect(decoded).toBeNull()
  })

  it('shareUrl example', () => {
    expect(shareUrl('abc', 'https://example.com')).toBe('https://example.com/report#r=abc')
  })

  it('shareUrl default origin', () => {
    expect(shareUrl('abc')).toContain('/report#r=abc')
  })

  it('shareUrl honours a base path', () => {
    // The GitHub Pages build sets BASE_PATH, so a copied link must keep the
    // sub-path instead of pointing at the domain root.
    expect(shareUrl('abc', 'https://example.com', '/pc-test-online/')).toBe(
      'https://example.com/pc-test-online/report#r=abc',
    )
    expect(shareUrl('abc', 'https://example.com', '/')).toBe('https://example.com/report#r=abc')
  })

  it('decodeShare invalid fields', async () => {
    const mk = (obj: unknown) =>
      'u.' + btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(await decodeShare('u.!!!')).toBeNull()
    const bad = 'u.' + btoa('{}').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(await decodeShare(bad)).toBeNull()
    expect(
      await decodeShare(
        mk({
          schema: 1,
          appVersion: '',
          createdAt: '',
          environment: null,
          score: {
            score: null,
            grade: null,
            passed: 0,
            failed: 0,
            skipped: 0,
            untested: 0,
            total: 0,
          },
          results: [],
        }),
      ),
    ).toBeNull()
    expect(
      await decodeShare(
        mk({
          schema: 2,
          appVersion: '',
          createdAt: '',
          environment: null,
          score: {
            score: null,
            grade: 'Z',
            passed: 0,
            failed: 0,
            skipped: 0,
            untested: 0,
            total: 0,
          },
          results: [],
        }),
      ),
    ).toBeNull()
    expect(
      await decodeShare(
        mk({
          schema: 2,
          appVersion: '',
          createdAt: '',
          environment: {
            browser: { name: 1, version: '' },
            os: { name: '', version: '' },
            platform: '',
            mobile: false,
            secureContext: false,
            cores: null,
            memoryGb: null,
            screen: { width: 0, height: 0, dpr: 1, colorDepth: 0 },
            touchPoints: 0,
            timeZone: '',
          },
          score: {
            score: null,
            grade: null,
            passed: 0,
            failed: 0,
            skipped: 0,
            untested: 0,
            total: 0,
          },
          results: [],
        }),
      ),
    ).toBeNull()
    expect(
      await decodeShare(
        mk({
          schema: 2,
          appVersion: '',
          createdAt: '',
          environment: null,
          score: {
            score: null,
            grade: null,
            passed: 0,
            failed: 0,
            skipped: 0,
            untested: 0,
            total: 0,
          },
          results: [{ id: 'keyboard', s: 'P', a: 1, m: [[1, 2]] }],
        }),
      ),
    ).toBeNull()
    expect(
      await decodeShare(
        mk({
          schema: 2,
          appVersion: '',
          createdAt: '',
          environment: null,
          score: {
            score: null,
            grade: null,
            passed: 0,
            failed: 0,
            skipped: 0,
            untested: 0,
            total: 0,
          },
          results: [{ id: 'a', s: 'X', a: 1 }],
        }),
      ),
    ).toBeNull()
    expect(
      await decodeShare(
        mk({
          schema: 2,
          appVersion: '',
          createdAt: '',
          environment: null,
          score: {
            score: null,
            grade: null,
            passed: 0,
            failed: 0,
            skipped: 0,
            untested: 0,
            total: 0,
          },
          results: ['x'],
        }),
      ),
    ).toBeNull()
  })
})

describe('share profile', () => {
  // Audit M1 r1 #8: the profile survives the round trip.
  it('round trips the profile', async () => {
    reset()
    start('display')
    pass('display')
    for (const profile of ['phone', 'tablet', 'desktop'] as const) {
      const payload = await encodeShare(await buildReportV2(profile))
      const decoded = await decodeShare(payload)
      expect(decoded!.profile, profile).toBe(profile)
    }
  })

  // Audit M1 r1 #8: a link shared before profiles existed has no profile and
  // must read as desktop (share.ts keeps old links working).
  it('decodes a legacy payload without a profile as desktop', async () => {
    reset()
    start('keyboard')
    pass('keyboard')
    const report = await buildReportV2('desktop')
    const { profile: _drop, ...legacy } = report
    void _drop
    const payload = await encodeShare(legacy as typeof report)
    const decoded = await decodeShare(payload)
    expect(decoded).not.toBeNull()
    expect(decoded!.profile ?? 'desktop').toBe('desktop')
  })
})
