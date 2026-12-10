import { describe, expect, it } from 'vitest'

import {
  ANALYSIS_HEIGHT,
  ANALYSIS_WIDTH,
  FROZEN_FRAME_MS,
  RESOLUTION_PRESETS,
  brightnessPercent,
  createFreezeState,
  deviceFacing,
  estimateFps,
  evaluateWebcamVerdict,
  facingMismatch,
  facingModeConstraint,
  formatLiveBadge,
  frameDifference,
  freezeReducer,
  isCoveredLens,
  isFrameStalled,
  luminanceStats,
  resolutionIdeal,
  sharpnessStats,
  snapshotFilename,
} from '../logic'

function flatFrame(value: number, width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = value
    data[i + 1] = value
    data[i + 2] = value
    data[i + 3] = 255
  }
  return data
}

/** A checkerboard: maximum sharpness for its size. */
function checkerboard(width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      const value = (x + y) % 2 === 0 ? 255 : 0
      data[offset] = value
      data[offset + 1] = value
      data[offset + 2] = value
      data[offset + 3] = 255
    }
  }
  return data
}

describe('estimateFps', () => {
  it('returns zero for fewer than two timestamps', () => {
    expect(estimateFps([])).toBe(0)
    expect(estimateFps([100])).toBe(0)
  })

  it('estimates 60 fps from 16.67 ms frames', () => {
    expect(estimateFps([0, 16.6667, 33.3333, 50])).toBeCloseTo(60, 0)
  })

  it('uses the median interval, so one stall does not skew the readout', () => {
    expect(estimateFps([0, 16.6667, 33.3333, 50, 1000])).toBeCloseTo(60, 0)
  })

  it('uses elapsed time rather than sample count alone', () => {
    expect(estimateFps([0, 1000])).toBe(1)
    expect(estimateFps([0, 500, 1000])).toBe(2)
  })

  it('returns zero for non-increasing timestamps', () => {
    expect(estimateFps([10, 10])).toBe(0)
    expect(estimateFps([20, 10])).toBe(0)
  })
})

describe('luminanceStats', () => {
  it('returns zeros for an empty buffer', () => {
    expect(luminanceStats(new Uint8ClampedArray())).toEqual({
      mean: 0,
      variance: 0,
      min: 0,
      max: 0,
      sampleCount: 0,
    })
  })

  it('computes a black frame', () => {
    const stats = luminanceStats(new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255]))
    expect(stats.mean).toBe(0)
    expect(stats.variance).toBe(0)
    expect(stats.sampleCount).toBe(2)
  })

  it('computes a white frame', () => {
    const stats = luminanceStats(new Uint8ClampedArray([255, 255, 255, 255]))
    expect(stats.mean).toBeCloseTo(255, 5)
    expect(stats.variance).toBe(0)
  })

  it('computes variance across mixed luminance', () => {
    const stats = luminanceStats(new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]))
    expect(stats.mean).toBeCloseTo(127.5, 5)
    expect(stats.variance).toBeCloseTo(16256.25, 5)
  })

  it('ignores alpha and trailing bytes', () => {
    const stats = luminanceStats(new Uint8ClampedArray([10, 20, 30, 99, 40, 50, 60, 1]))
    expect(stats.sampleCount).toBe(2)
    expect(stats.mean).toBeCloseTo(
      (0.2126 * 10 + 0.7152 * 20 + 0.0722 * 30 + 0.2126 * 40 + 0.7152 * 50 + 0.0722 * 60) / 2,
      5,
    )
  })
})

describe('brightness helpers', () => {
  it('maps mean luma to a 0-100 percentage', () => {
    expect(brightnessPercent(0)).toBe(0)
    expect(brightnessPercent(255)).toBe(100)
    expect(brightnessPercent(127.5)).toBeCloseTo(50, 5)
  })

  it('clamps non-finite input', () => {
    expect(brightnessPercent(Number.NaN)).toBe(0)
    expect(brightnessPercent(Number.POSITIVE_INFINITY)).toBe(0)
  })
})

describe('sharpnessStats', () => {
  it('scores a flat frame as zero', () => {
    const stats = sharpnessStats(flatFrame(120, 32, 24), 32, 24)
    expect(stats.raw).toBeCloseTo(0, 6)
    expect(stats.score).toBeCloseTo(0, 6)
  })

  it('scores a checkerboard far higher than a flat frame', () => {
    const flat = sharpnessStats(flatFrame(120, 32, 24), 32, 24).score
    const busy = sharpnessStats(checkerboard(32, 24), 32, 24).score
    expect(busy).toBeGreaterThan(flat + 20)
    expect(busy).toBeLessThanOrEqual(100)
    expect(busy).toBeGreaterThan(0)
  })

  it('returns zero when the frame is too small for a Laplacian', () => {
    expect(sharpnessStats(flatFrame(10, 2, 2), 2, 2)).toEqual({ score: 0, raw: 0 })
  })

  it('never exceeds 100', () => {
    const stats = sharpnessStats(checkerboard(64, 64), 64, 64)
    expect(stats.score).toBeLessThanOrEqual(100)
    expect(stats.score).toBeGreaterThanOrEqual(0)
  })
})

describe('isCoveredLens', () => {
  it('detects a black, low-variance frame with defaults', () => {
    expect(isCoveredLens(luminanceStats(new Uint8ClampedArray([0, 0, 0, 255])))).toBe(true)
  })

  it('rejects a bright frame', () => {
    expect(isCoveredLens(luminanceStats(new Uint8ClampedArray([255, 255, 255, 255])))).toBe(false)
  })

  it('rejects a dark but noisy frame', () => {
    const stats = { mean: 5, variance: 500, min: 0, max: 40, sampleCount: 2 }
    expect(isCoveredLens(stats)).toBe(false)
  })

  it('honors explicit thresholds', () => {
    const stats = { mean: 20, variance: 50, min: 0, max: 40, sampleCount: 2 }
    expect(isCoveredLens(stats, { luminanceThreshold: 25, varianceThreshold: 100 })).toBe(true)
    expect(isCoveredLens(stats, { luminanceThreshold: 10, varianceThreshold: 100 })).toBe(false)
  })
})

describe('isFrameStalled', () => {
  it('is true when there are no frames', () => {
    expect(isFrameStalled([], 1000)).toBe(true)
  })

  it('is false when the last frame is recent', () => {
    expect(isFrameStalled([950], 1000, 100)).toBe(false)
  })

  it('is true when the last frame is older than the timeout', () => {
    expect(isFrameStalled([0], 2000, 1000)).toBe(true)
  })

  it('uses the default timeout', () => {
    expect(isFrameStalled([0], 1500)).toBe(true)
    expect(isFrameStalled([1400], 1500)).toBe(false)
  })
})

describe('frameDifference', () => {
  it('is zero for identical frames', () => {
    const frame = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255])
    expect(frameDifference(frame, frame.slice())).toBe(0)
  })

  it('measures luminance differences', () => {
    const a = new Uint8ClampedArray([0, 0, 0, 255])
    const b = new Uint8ClampedArray([255, 255, 255, 255])
    expect(frameDifference(a, b)).toBeCloseTo(255, 5)
  })

  it('returns infinity for different-sized buffers', () => {
    const a = new Uint8ClampedArray([0, 0, 0, 255])
    const b = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255])
    expect(frameDifference(a, b)).toBe(Number.POSITIVE_INFINITY)
  })
})

describe('freezeReducer', () => {
  it('starts unfrozen and stamps the first frame', () => {
    const state = freezeReducer(createFreezeState(), null, 1000)
    expect(state.frozen).toBe(false)
    expect(state.changedAt).toBe(1000)
  })

  it('restarts the clock whenever the frame changes', () => {
    let state = freezeReducer(createFreezeState(), null, 0)
    state = freezeReducer(state, 0, 100)
    state = freezeReducer(state, 5, 200)
    expect(state.changedAt).toBe(200)
    expect(state.frozen).toBe(false)
  })

  it('freezes once identical frames have lasted 2 s', () => {
    let state = freezeReducer(createFreezeState(), null, 0)
    state = freezeReducer(state, 0, 100)
    state = freezeReducer(state, 0, 100 + FROZEN_FRAME_MS)
    expect(state.frozen).toBe(true)
    state = freezeReducer(state, 5, 100 + FROZEN_FRAME_MS + 10)
    expect(state.frozen).toBe(false)
  })

  it('unfreezes as soon as motion returns', () => {
    let state = freezeReducer(createFreezeState(), null, 0)
    state = freezeReducer(state, 0, 5000)
    expect(state.frozen).toBe(true)
    state = freezeReducer(state, 12, 5100)
    expect(state.frozen).toBe(false)
  })
})

describe('resolution presets', () => {
  it('exposes Auto, 720p, 1080p and 4K', () => {
    expect(RESOLUTION_PRESETS.map((p) => p.label)).toEqual(['Auto', '720p', '1080p', '4K'])
    expect(RESOLUTION_PRESETS[2]).toEqual({ label: '1080p', width: 1920, height: 1080 })
  })

  it('builds ideal constraints, and none for Auto', () => {
    expect(resolutionIdeal(RESOLUTION_PRESETS[0]!)).toEqual({ width: undefined, height: undefined })
    expect(resolutionIdeal(RESOLUTION_PRESETS[1]!)).toEqual({
      width: { ideal: 1280 },
      height: { ideal: 720 },
    })
  })

  it('analyses at 160x90', () => {
    expect(ANALYSIS_WIDTH).toBe(160)
    expect(ANALYSIS_HEIGHT).toBe(90)
  })
})

describe('formatLiveBadge', () => {
  it('formats resolution and rate', () => {
    expect(formatLiveBadge(1280, 720, 30)).toBe('1280×720 · 30 fps')
  })

  it('shows a dash for an unknown rate or geometry', () => {
    expect(formatLiveBadge(1280, 720, 0)).toBe('1280×720 · — fps')
    expect(formatLiveBadge(0, 0, 30)).toBe('—')
  })
})

describe('snapshotFilename', () => {
  it('builds pc-test-webcam-<time>.png', () => {
    const name = snapshotFilename(new Date('2026-01-02T03:04:05.678Z'))
    expect(name).toBe('pc-test-webcam-2026-01-02T03-04-05-678Z.png')
  })
})

describe('evaluateWebcamVerdict', () => {
  const base = { width: 1280, height: 720, measuredFps: 30, frozen: false, brightness: 45 }

  it('returns null before a frame arrives', () => {
    expect(evaluateWebcamVerdict({ ...base, width: 0 })).toBeNull()
    expect(evaluateWebcamVerdict({ ...base, measuredFps: 0 })).toBeNull()
  })

  it('passes a healthy 720p30 stream', () => {
    expect(evaluateWebcamVerdict(base)).toEqual({
      verdict: 'pass',
      reasonKey: 'tests.webcam.suggest.works',
    })
  })

  it('fails a low but non-zero frame rate', () => {
    expect(evaluateWebcamVerdict({ ...base, measuredFps: 8 })).toEqual({
      verdict: 'fail',
      reasonKey: 'tests.webcam.suggest.lowFps',
    })
  })

  it('fails a frozen image', () => {
    expect(evaluateWebcamVerdict({ ...base, frozen: true })?.reasonKey).toBe(
      'tests.webcam.suggest.frozen',
    )
  })

  it('fails a too-dark image', () => {
    expect(evaluateWebcamVerdict({ ...base, brightness: 5 })?.reasonKey).toBe(
      'tests.webcam.suggest.tooDark',
    )
  })
})

describe('facingModeConstraint', () => {
  it('adds no constraint when facing is undefined (desktop webcam)', () => {
    expect(facingModeConstraint(undefined)).toEqual({})
  })

  it('requests the user camera as an ideal constraint', () => {
    expect(facingModeConstraint('user')).toEqual({ facingMode: { ideal: 'user' } })
  })

  it('requests the environment camera as an ideal constraint', () => {
    expect(facingModeConstraint('environment')).toEqual({ facingMode: { ideal: 'environment' } })
  })
})

describe('deviceFacing', () => {
  it('reads the facing from getCapabilities when present', () => {
    const device = {
      getCapabilities: () => ({ facingMode: 'environment' }),
    } as unknown as MediaDeviceInfo
    expect(deviceFacing(device)).toBe('environment')
  })

  it('returns undefined when the device has no getCapabilities', () => {
    expect(deviceFacing({} as MediaDeviceInfo)).toBeUndefined()
  })

  it('returns undefined when the capability facing is unknown', () => {
    const device = {
      getCapabilities: () => ({ facingMode: 'left' }),
    } as unknown as MediaDeviceInfo
    expect(deviceFacing(device)).toBeUndefined()
  })

  it('reads the facing from the array form the spec exposes', () => {
    const device = {
      getCapabilities: () => ({ facingMode: ['environment'] }),
    } as unknown as MediaDeviceInfo
    expect(deviceFacing(device)).toBe('environment')
  })

  it('returns undefined when the array advertises several facings', () => {
    const device = {
      getCapabilities: () => ({ facingMode: ['user', 'environment'] }),
    } as unknown as MediaDeviceInfo
    expect(deviceFacing(device)).toBeUndefined()
  })
})

describe('facingMismatch', () => {
  it('accepts when no facing was requested (desktop webcam)', () => {
    expect(facingMismatch(undefined, 'user', ['user'])).toBe(false)
  })

  it('accepts when the track facing matches the request', () => {
    expect(facingMismatch('environment', 'environment', [])).toBe(false)
  })

  it('rejects when the track facing differs from the request', () => {
    expect(facingMismatch('environment', 'user', [])).toBe(true)
  })

  it('falls back to known device facings when the track reports none', () => {
    expect(facingMismatch('environment', undefined, ['user'])).toBe(true)
    expect(facingMismatch('environment', undefined, ['environment'])).toBe(false)
  })

  it('accepts when the track reports no facing and no device facings are known', () => {
    expect(facingMismatch('environment', undefined, [])).toBe(false)
    expect(facingMismatch('environment', undefined, [undefined])).toBe(false)
  })
})
