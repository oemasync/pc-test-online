import { describe, expect, it, vi, afterEach } from 'vitest'

import {
  BLINK_PATTERN_MS,
  TORCH_FACING,
  isTorchSupported,
  readTorchCapability,
  torchConstraint,
} from '../logic'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('isTorchSupported', () => {
  it('is true when getUserMedia exists', () => {
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => {} } })
    expect(isTorchSupported()).toBe(true)
  })

  it('is false when mediaDevices.getUserMedia is missing', () => {
    vi.stubGlobal('navigator', { mediaDevices: {} })
    expect(isTorchSupported()).toBe(false)
  })

  it('is false when navigator has no mediaDevices', () => {
    vi.stubGlobal('navigator', {})
    expect(isTorchSupported()).toBe(false)
  })
})

describe('readTorchCapability', () => {
  it('is true when the capabilities carry a torch set to true', () => {
    expect(readTorchCapability({ torch: true } as unknown as MediaTrackCapabilities)).toBe(true)
  })

  it('is false when the capabilities carry torch: false', () => {
    expect(readTorchCapability({ torch: false } as unknown as MediaTrackCapabilities)).toBe(false)
  })

  it('is false when the capabilities have no torch key', () => {
    expect(readTorchCapability({ width: {} } as unknown as MediaTrackCapabilities)).toBe(false)
  })

  it('is false for null capabilities', () => {
    expect(readTorchCapability(null)).toBe(false)
  })

  it('is false for undefined capabilities', () => {
    expect(readTorchCapability(undefined)).toBe(false)
  })
})

describe('torchConstraint', () => {
  it('builds an advanced torch-on constraint', () => {
    expect(torchConstraint(true)).toEqual({ advanced: [{ torch: true }] })
  })

  it('builds an advanced torch-off constraint', () => {
    expect(torchConstraint(false)).toEqual({ advanced: [{ torch: false }] })
  })
})

describe('blink pattern', () => {
  it('faces the back camera', () => {
    expect(TORCH_FACING).toBe('environment')
  })

  it('alternates on and off phases', () => {
    expect(BLINK_PATTERN_MS.map((p) => p.on)).toEqual([true, false, true, false])
  })
})
