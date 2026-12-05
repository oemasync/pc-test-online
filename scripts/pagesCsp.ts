import fs from 'node:fs'

/**
 * Directives a `<meta http-equiv="Content-Security-Policy">` policy cannot carry.
 *
 * `frame-ancestors` is ignored in a meta policy (and browsers that do not ignore
 * it discard the whole policy), `report-uri` / `report-to` need a header, and
 * `sandbox` is meta-forbidden. GitHub Pages cannot send custom headers, so the
 * Pages build drops exactly these and keeps the rest of the allowlist verbatim.
 */
const META_UNSUPPORTED = ['frame-ancestors', 'report-uri', 'report-to', 'sandbox']

/** Rewrite a shipped CSP header value into the equivalent meta-tag policy. */
export function toMetaCsp(header: string): string {
  return header
    .split(';')
    .map((directive) => directive.trim())
    .filter((directive) => directive.length > 0)
    .filter((directive) => !META_UNSUPPORTED.includes(directive.split(/\s+/)[0] ?? ''))
    .join('; ')
}

/**
 * Read the `Content-Security-Policy` add_header out of nginx/security-headers.conf
 * (the single source of truth) and return it as a meta-tag policy.
 */
export function readMetaCsp(confPath: string): string {
  const raw = fs.readFileSync(confPath, 'utf8')
  const match = raw.match(/add_header\s+Content-Security-Policy\s+"((?:[^"\\]|\\.)*)"/)
  const header = match?.[1]
  if (!header) throw new Error(`no Content-Security-Policy add_header found in ${confPath}`)
  return toMetaCsp(header.replace(/\\"/g, '"'))
}
