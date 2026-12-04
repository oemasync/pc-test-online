import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CERT_PATH,
  DEFAULT_KEY_PATH,
  httpsOptions,
  type FileReader,
} from './httpsOptions'

/** A reader backed by an in-memory map; missing keys throw like readFileSync. */
function reader(files: Record<string, string>): FileReader {
  return (path: string) => {
    const value = files[path]
    if (value === undefined) {
      throw new Error(`ENOENT: no such file or directory, open '${path}'`)
    }
    return value
  }
}

const PAIR: Record<string, string> = {
  [DEFAULT_CERT_PATH]: 'default-cert-pem',
  [DEFAULT_KEY_PATH]: 'default-key-pem',
}

describe('httpsOptions', () => {
  it('returns undefined when no HTTPS variable is set (plain http default)', () => {
    expect(httpsOptions({}, reader(PAIR))).toBeUndefined()
    expect(httpsOptions({ HTTPS: '0', NODE_ENV: 'production' }, reader(PAIR))).toBeUndefined()
  })

  it('uses the .certs pair when HTTPS=1', () => {
    expect(httpsOptions({ HTTPS: '1' }, reader(PAIR))).toEqual({
      cert: 'default-cert-pem',
      key: 'default-key-pem',
    })
  })

  it('prefers HTTPS_CERT/HTTPS_KEY over the .certs defaults', () => {
    const files: Record<string, string> = {
      ...PAIR,
      '/etc/ssl/mine.crt': 'my-cert',
      '/etc/ssl/mine.key': 'my-key',
    }
    const env = { HTTPS_CERT: '/etc/ssl/mine.crt', HTTPS_KEY: '/etc/ssl/mine.key' }
    expect(httpsOptions(env, reader(files))).toEqual({ cert: 'my-cert', key: 'my-key' })
  })

  it('throws with the npm run cert hint when HTTPS=1 and the pair is missing', () => {
    expect(() => httpsOptions({ HTTPS: '1' }, reader({}))).toThrow(/npm run cert/)
    expect(() => httpsOptions({ HTTPS: '1' }, reader({}))).toThrow(/\.certs\/dev-cert\.pem/)
  })

  it('throws when only one of HTTPS_CERT / HTTPS_KEY is set', () => {
    expect(() => httpsOptions({ HTTPS_CERT: '/etc/ssl/mine.crt' }, reader(PAIR))).toThrow(
      /must be set together/
    )
    expect(() => httpsOptions({ HTTPS_KEY: '/etc/ssl/mine.key' }, reader(PAIR))).toThrow(
      /must be set together/
    )
  })

  it('names the unreadable path when an explicit HTTPS_CERT file is missing', () => {
    const env = { HTTPS_CERT: '/nope/missing.crt', HTTPS_KEY: '/nope/missing.key' }
    expect(() => httpsOptions(env, reader({}))).toThrow(/\/nope\/missing\.crt/)
  })
})