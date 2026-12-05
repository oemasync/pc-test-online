/**
 * HTTPS options for the Vite dev and preview servers.
 *
 * Kept pure and free of `node:fs` so it can be unit-tested: the caller passes
 * `process.env` and a file reader, and gets back either `undefined` (serve
 * plain http - the default, and what CI, e2e and the size/CSP checks use) or
 * the `{ cert, key }` pair to hand to `server.https` / `preview.https`.
 *
 * Resolution order:
 *   1. `HTTPS_CERT` + `HTTPS_KEY` set  -> use those files (your own cert).
 *   2. `HTTPS=1`                        -> use .certs/dev-cert.pem + dev-key.pem.
 *   3. otherwise                        -> undefined (plain http).
 *
 * Asking for HTTPS with missing or unreadable files throws, because silently
 * falling back to http would put the browser back in an insecure context and
 * the camera/mic/sensor tests would fail in a much harder way to diagnose.
 */

export interface HttpsOptions {
  cert: string
  key: string
}

/** Reads a file as text; throws when it cannot be read (mirrors fs.readFileSync). */
export type FileReader = (path: string) => string

export const DEFAULT_CERT_PATH = '.certs/dev-cert.pem'
export const DEFAULT_KEY_PATH = '.certs/dev-key.pem'

const CERT_HINT = 'Run `npm run cert` to generate .certs/dev-cert.pem and .certs/dev-key.pem.'

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function readOrThrow(readFile: FileReader, path: string, variable: string): string {
  try {
    return readFile(path)
  } catch (err) {
    const why = message(err)
    throw new Error(`Cannot read ${variable} file "${path}": ${why}`, { cause: err })
  }
}

export function httpsOptions(
  env: Record<string, string | undefined>,
  readFile: FileReader,
): HttpsOptions | undefined {
  const certPath = env.HTTPS_CERT?.trim() ?? ''
  const keyPath = env.HTTPS_KEY?.trim() ?? ''
  const httpsFlag = env.HTTPS === '1'

  if (!httpsFlag && certPath === '' && keyPath === '') return undefined

  if (certPath !== '' && keyPath !== '') {
    return {
      cert: readOrThrow(readFile, certPath, 'HTTPS_CERT'),
      key: readOrThrow(readFile, keyPath, 'HTTPS_KEY'),
    }
  }

  if (certPath !== '' || keyPath !== '') {
    const got = `HTTPS_CERT="${certPath}", HTTPS_KEY="${keyPath}"`
    throw new Error(`HTTPS_CERT and HTTPS_KEY must be set together (got ${got}).`)
  }

  try {
    return { cert: readFile(DEFAULT_CERT_PATH), key: readFile(DEFAULT_KEY_PATH) }
  } catch (err) {
    const why = message(err)
    throw new Error(`HTTPS=1 but the dev certificate could not be read: ${why} ${CERT_HINT}`, {
      cause: err,
    })
  }
}
