import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { readMetaCsp, toMetaCsp } from './pagesCsp'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CONF = path.join(__dirname, '..', 'nginx', 'security-headers.conf')

describe('toMetaCsp', () => {
  it('drops the directives a meta policy cannot carry', () => {
    const out = toMetaCsp(
      "default-src 'self'; frame-ancestors 'none'; report-uri /csp; report-to csp; sandbox allow-scripts; script-src 'self'",
    )
    expect(out).toBe("default-src 'self'; script-src 'self'")
  })

  it('keeps every other directive verbatim, in order', () => {
    const header =
      "default-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; script-src 'self'; style-src 'self'; worker-src 'self' blob:; manifest-src 'self'; font-src 'self'; media-src 'self' blob: mediastream:; img-src 'self' data: blob:; connect-src 'self'"
    expect(toMetaCsp(header)).toBe(header)
  })

  it('keeps the sources the app needs: blob: workers, the SW and mediastream', () => {
    const out = toMetaCsp(
      "default-src 'self'; worker-src 'self' blob:; media-src 'self' blob: mediastream:",
    )
    expect(out).toContain("worker-src 'self' blob:")
    expect(out).toContain("media-src 'self' blob: mediastream:")
  })
})

describe('readMetaCsp', () => {
  it('reads the shipped nginx policy and drops only frame-ancestors', () => {
    const csp = readMetaCsp(CONF)
    expect(csp).not.toContain('frame-ancestors')
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("worker-src 'self' blob:")
    expect(csp).toContain("script-src 'self'")
    // The shipped header has no report-uri/report-to/sandbox, so the meta policy
    // must be the header minus exactly one directive.
    const raw = fs.readFileSync(CONF, 'utf8')
    const header =
      raw.match(/add_header\s+Content-Security-Policy\s+"((?:[^"\\]|\\.)*)"/)?.[1] ?? ''
    expect(csp).toBe(toMetaCsp(header.replace(/\\"/g, '"')))
    expect(header.split(';').length - csp.split(';').length).toBe(1)
  })
})
