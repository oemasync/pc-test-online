import { describe, expect, it } from 'vitest'
import {
  canPassNfc,
  formatRecordTypes,
  initialNfcState,
  isNfcSupported,
  nfcDetails,
  nfcErrorMessage,
  reduceNfc,
  truncateSerial,
} from '../logic'

const read = (serial = '04a2b3c4d5e6f7') =>
  reduceNfc(initialNfcState, {
    type: 'read',
    serial,
    recordTypes: ['text', 'url'],
    recordCount: 2,
    at: 1_000,
  })

describe('nfc logic', () => {
  it('starts idle and never passes without a read', () => {
    expect(initialNfcState.phase).toBe('idle')
    expect(canPassNfc(initialNfcState)).toBe(false)
  })

  it('detects support by feature, not by user agent', () => {
    expect(isNfcSupported({ NDEFReader: class {} } as unknown as Window)).toBe(true)
    expect(isNfcSupported({} as Window)).toBe(false)
    expect(isNfcSupported(undefined)).toBe(false)
  })

  it('passes on the first successful read', () => {
    const s = read()
    expect(s.phase).toBe('read')
    expect(s.reads).toBe(1)
    expect(canPassNfc(s)).toBe(true)
  })

  it('counts repeated reads', () => {
    const s = reduceNfc(read(), {
      type: 'read',
      serial: '04a2b3c4d5e6f7',
      recordTypes: ['text'],
      recordCount: 1,
      at: 2_000,
    })
    expect(s.reads).toBe(2)
    expect(s.tag?.recordTypes).toBe('text')
  })

  it('goes scanning on a scan and keeps the previous tag and pass', () => {
    const s = reduceNfc(read(), { type: 'scan' })
    expect(s.phase).toBe('scanning')
    expect(s.error).toBeNull()
    // The pass is earned and stays earned while a new scan runs.
    expect(canPassNfc(s)).toBe(true)
  })

  it('reports an error state without losing the read count or the pass', () => {
    const s = reduceNfc(read(), { type: 'error', message: 'read' })
    expect(s.phase).toBe('error')
    expect(s.error).toBe('read')
    expect(s.reads).toBe(1)
    // A later error must not revoke a pass that was already earned.
    expect(canPassNfc(s)).toBe(true)
  })

  it('keeps the pass after Scan again', () => {
    const s = reduceNfc(read(), { type: 'scan' })
    expect(s.phase).toBe('scanning')
    expect(canPassNfc(s)).toBe(true)
  })

  it('maps a DOMException name to the advice the tester needs', () => {
    expect(nfcErrorMessage('NotAllowedError')).toBe('permission')
    expect(nfcErrorMessage('NotReadableError')).toBe('hardware')
    expect(nfcErrorMessage('NotSupportedError')).toBe('hardware')
    expect(nfcErrorMessage('AbortError')).toBe('read')
    expect(nfcErrorMessage(undefined)).toBe('read')
  })

  it('goes unsupported and ignores later events', () => {
    const u = reduceNfc(initialNfcState, { type: 'unsupported' })
    expect(u.phase).toBe('unsupported')
    expect(reduceNfc(u, { type: 'scan' })).toBe(u)
    expect(canPassNfc(u)).toBe(false)
  })

  it('resets to idle', () => {
    expect(reduceNfc(read(), { type: 'reset' })).toEqual(initialNfcState)
  })

  it('keeps only the last 4 characters of the serial', () => {
    expect(truncateSerial('04a2b3c4d5e6f7')).toBe('E6F7')
    expect(truncateSerial('04:A2:B3')).toBe('A2B3')
    expect(truncateSerial('')).toBe('????')
    // Non-hex characters are stripped, so a serial with none is unknown.
    expect(truncateSerial('xy')).toBe('????')
  })

  it('formats the record types', () => {
    expect(formatRecordTypes('text,url')).toBe('text,url')
    expect(formatRecordTypes('')).toBe('—')
  })

  it('records the serial tail and record types, never the full serial', () => {
    const d = nfcDetails(read())
    expect(d).toEqual({
      supported: true,
      reads: 1,
      recordTypes: 'text,url',
      recordCount: 2,
      serialTail: 'E6F7',
    })
    const serialised = JSON.stringify(d)
    expect(serialised).not.toMatch(/04a2b3c4d5e6f7/i)
    expect(serialised).not.toMatch(/serial(?!tail)/i)
  })
})
