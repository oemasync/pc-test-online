/**
 * Pure helpers for the webcam test module.
 *
 * Every non-trivial computation lives here: frame-rate estimation, luminance
 * and sharpness statistics over a small RGBA buffer, frozen-frame detection and
 * the pass/fail suggestion. No Vue or DOM dependencies.
 */

/**
 * `MediaTrackConstraintSet` extended with the non-standard `torch` and
 * `focusMode` capabilities. Browsers expose these on real tracks but the
 * standard lib.dom types omit them, so one typed alias avoids the
 * `as unknown as` double casts at each call site.
 */
export type ExtendedConstraintSet = MediaTrackConstraintSet & {
  torch?: boolean
  focusMode?: string
}

export interface LuminanceStats {
  readonly mean: number
  readonly variance: number
  readonly min: number
  readonly max: number
  readonly sampleCount: number
}

export interface SharpnessStats {
  /** Variance of the Laplacian response, normalised to 0-100. */
  readonly score: number
  /** Raw Laplacian variance before normalisation. */
  readonly raw: number
}

export interface CoveredLensOptions {
  readonly luminanceThreshold?: number
  readonly varianceThreshold?: number
}

export const BRIGHTNESS_TOO_DARK = 15
export const BRIGHTNESS_OVEREXPOSED = 90
/** Frames identical for longer than this are a frozen image. */
export const FROZEN_FRAME_MS = 2000
/** Analysis runs at ~4 Hz on a 160x90 downscale. */
export const ANALYSIS_WIDTH = 160
export const ANALYSIS_HEIGHT = 90
export const ANALYSIS_INTERVAL_MS = 250

const RED_WEIGHT = 0.2126
const GREEN_WEIGHT = 0.7152
const BLUE_WEIGHT = 0.0722
const DEFAULT_COVERED_LENS_LUMINANCE_THRESHOLD = 10
const DEFAULT_COVERED_LENS_VARIANCE_THRESHOLD = 100
const DEFAULT_STALL_TIMEOUT_MS = 1000
const DEFAULT_STATIC_EPSILON = 0.25
/** Laplacian variance that maps to a sharpness score of 100. */
const SHARPNESS_REFERENCE_VARIANCE = 900

function luma(data: Uint8ClampedArray, offset: number): number {
  return (
    RED_WEIGHT * (data[offset] as number) +
    GREEN_WEIGHT * (data[offset + 1] as number) +
    BLUE_WEIGHT * (data[offset + 2] as number)
  )
}

/**
 * Estimate a frame rate in frames per second from frame timestamps.
 *
 * Uses the median interval in the supplied window so one long stall does not
 * skew the live readout. Timestamps are expected to be in milliseconds.
 */
export function estimateFps(timestamps: readonly number[]): number {
  if (timestamps.length < 2) {
    return 0
  }

  const intervals: number[] = []
  for (let index = 1; index < timestamps.length; index += 1) {
    intervals.push((timestamps[index] as number) - (timestamps[index - 1] as number))
  }

  intervals.sort((left, right) => left - right)
  const middle = Math.floor(intervals.length / 2)
  const medianInterval =
    intervals.length % 2 === 1
      ? (intervals[middle] as number)
      : ((intervals[middle - 1] as number) + (intervals[middle] as number)) / 2

  if (medianInterval <= 0) {
    return 0
  }

  return 1000 / medianInterval
}

/**
 * Compute luminance statistics for an RGBA pixel buffer in one pass.
 */
export function luminanceStats(data: Uint8ClampedArray): LuminanceStats {
  const pixelCount = Math.floor(data.length / 4)

  if (pixelCount === 0) {
    return { mean: 0, variance: 0, min: 0, max: 0, sampleCount: 0 }
  }

  let count = 0
  let mean = 0
  let squaredDeviationSum = 0
  let min = 255
  let max = 0

  for (let index = 0; index < pixelCount; index += 1) {
    const luminance = luma(data, index * 4)

    count += 1
    const delta = luminance - mean
    mean += delta / count
    const deltaAfterMean = luminance - mean
    squaredDeviationSum += delta * deltaAfterMean

    if (luminance < min) min = luminance
    if (luminance > max) max = luminance
  }

  return { mean, variance: squaredDeviationSum / count, min, max, sampleCount: count }
}

/**
 * Sharpness from the variance of a 4-neighbour Laplacian over the luminance
 * plane, normalised to 0-100.
 *
 * `width`/`height` describe the buffer geometry; a 1-pixel border is skipped.
 */
export function sharpnessStats(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): SharpnessStats {
  if (width < 3 || height < 3) return { score: 0, raw: 0 }

  let count = 0
  let sum = 0
  let squaredSum = 0

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const offset = (y * width + x) * 4
      const centre = luma(data, offset)
      const up = luma(data, offset - width * 4)
      const down = luma(data, offset + width * 4)
      const left = luma(data, offset - 4)
      const right = luma(data, offset + 4)
      const laplacian = 4 * centre - up - down - left - right
      count += 1
      sum += laplacian
      squaredSum += laplacian * laplacian
    }
  }

  if (count === 0) return { score: 0, raw: 0 }
  const mean = sum / count
  const variance = squaredSum / count - mean * mean
  const raw = Math.max(0, variance)
  const score = Math.min(100, Math.max(0, (raw / SHARPNESS_REFERENCE_VARIANCE) * 100))
  return { score, raw }
}

/** Brightness as a 0-100 percentage of the mean luma. */
export function brightnessPercent(mean: number): number {
  if (!Number.isFinite(mean)) return 0
  return Math.min(100, Math.max(0, (mean / 255) * 100))
}

/**
 * Report whether a frame looks like a covered lens: near-black and low variance.
 */
export function isCoveredLens(stats: LuminanceStats, options: CoveredLensOptions = {}): boolean {
  const luminanceThreshold = options.luminanceThreshold ?? DEFAULT_COVERED_LENS_LUMINANCE_THRESHOLD
  const varianceThreshold = options.varianceThreshold ?? DEFAULT_COVERED_LENS_VARIANCE_THRESHOLD

  return stats.mean <= luminanceThreshold && stats.variance <= varianceThreshold
}

/**
 * Report whether frame presentation has stalled.
 */
export function isFrameStalled(
  timestamps: readonly number[],
  now: number,
  stallTimeoutMs: number = DEFAULT_STALL_TIMEOUT_MS,
): boolean {
  if (timestamps.length === 0) return true
  const last = timestamps[timestamps.length - 1] as number
  return now - last > stallTimeoutMs
}

/**
 * Mean absolute luminance difference between two RGBA buffers.
 * Returns Infinity when the buffers describe different geometries.
 */
export function frameDifference(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  const pixelCountA = Math.floor(a.length / 4)
  const pixelCountB = Math.floor(b.length / 4)

  if (pixelCountA !== pixelCountB) return Number.POSITIVE_INFINITY
  if (pixelCountA === 0) return 0

  let sum = 0
  for (let index = 0; index < pixelCountA; index += 1) {
    const offset = index * 4
    sum += Math.abs(luma(a, offset) - luma(b, offset))
  }
  return sum / pixelCountA
}

export interface FreezeState {
  /** Timestamp of the last frame that differed from the previous one. */
  readonly changedAt: number
  readonly frozen: boolean
}

export function createFreezeState(): FreezeState {
  return { changedAt: 0, frozen: false }
}

/**
 * Frozen-frame reducer: a frame counts as frozen once every difference stays
 * below `epsilon` for longer than `timeoutMs`.
 */
export function freezeReducer(
  state: FreezeState,
  difference: number | null,
  now: number,
  epsilon: number = DEFAULT_STATIC_EPSILON,
  timeoutMs: number = FROZEN_FRAME_MS,
): FreezeState {
  if (difference === null) return { changedAt: now, frozen: false }
  if (difference > epsilon) return { changedAt: now, frozen: false }
  const frozen = now - state.changedAt > timeoutMs
  return { changedAt: state.changedAt, frozen }
}

export interface ResolutionRequest {
  readonly label: string
  readonly width: number
  readonly height: number
}

export const RESOLUTION_PRESETS: readonly ResolutionRequest[] = [
  { label: 'Auto', width: 0, height: 0 },
  { label: '720p', width: 1280, height: 720 },
  { label: '1080p', width: 1920, height: 1080 },
  { label: '4K', width: 3840, height: 2160 },
]

export function resolutionIdeal(preset: ResolutionRequest): MediaTrackConstraints {
  if (preset.width === 0 || preset.height === 0) return { width: undefined, height: undefined }
  return {
    width: { ideal: preset.width },
    height: { ideal: preset.height },
  }
}

export type Verdict = 'pass' | 'fail'

export interface WebcamVerdict {
  readonly verdict: Verdict
  /** i18n key under `tests.webcam.suggest.*`. */
  readonly reasonKey: string
}

/**
 * Turn the collected evidence into a suggestion, or null when there is not
 * enough of it yet.
 */
export function evaluateWebcamVerdict(input: {
  readonly width: number
  readonly height: number
  readonly measuredFps: number
  readonly frozen: boolean
  readonly brightness: number
}): WebcamVerdict | null {
  if (input.width <= 0 || input.height <= 0) return null
  if (input.measuredFps < 15) {
    return input.measuredFps > 0
      ? { verdict: 'fail', reasonKey: 'tests.webcam.suggest.lowFps' }
      : null
  }
  if (input.frozen) return { verdict: 'fail', reasonKey: 'tests.webcam.suggest.frozen' }
  if (input.brightness < BRIGHTNESS_TOO_DARK) {
    return { verdict: 'fail', reasonKey: 'tests.webcam.suggest.tooDark' }
  }
  return { verdict: 'pass', reasonKey: 'tests.webcam.suggest.works' }
}

/** `1280×720 · 30 fps` — the live badge line. */
export function formatLiveBadge(width: number, height: number, fps: number): string {
  if (width <= 0 || height <= 0) return '—'
  const rate = Number.isFinite(fps) && fps > 0 ? String(Math.round(fps)) : '—'
  return `${width}×${height} · ${rate} fps`
}

/** `pc-test-webcam-<time>.png` */
export function snapshotFilename(date: Date = new Date()): string {
  const iso = date.toISOString().replace(/[:.]/g, '-')
  return `pc-test-webcam-${iso}.png`
}

/**
 * The side of the phone a camera faces. `undefined` is the desktop webcam
 * behaviour: no facing constraint is added, so the browser picks the default
 * camera exactly as it did before the phone camera modules existed.
 */
export type FacingMode = 'user' | 'environment'

/**
 * Build the `facingMode` constraint for a camera request.
 *
 * `undefined` returns an empty object so the caller can spread it without
 * changing the desktop request. A set facing mode is requested as an *ideal*
 * (not `exact`) so a device with a single camera still resolves instead of
 * throwing OverconstrainedError.
 */
export function facingModeConstraint(facing: FacingMode | undefined): {
  facingMode?: { ideal: FacingMode }
} {
  if (facing === undefined) return {}
  return { facingMode: { ideal: facing } }
}

/**
 * Read the facing a device advertises through its capabilities, if the browser
 * exposes it. `InputDeviceInfo.getCapabilities()` is non-standard but present on
 * the browsers that can enumerate physical cameras.
 */
export function deviceFacing(device: MediaDeviceInfo): FacingMode | undefined {
  const caps = (
    device as MediaDeviceInfo & { getCapabilities?: () => MediaTrackCapabilities }
  ).getCapabilities?.()
  const facing = (caps as { facingMode?: unknown } | undefined)?.facingMode
  // The spec exposes facingMode as an array ('user' | 'environment' listed
  // once each); some engines have shipped a bare string. Accept both, and
  // treat a multi-entry list as unknown rather than guessing.
  const candidates = Array.isArray(facing) ? facing : [facing]
  const known = candidates.filter((f): f is FacingMode => f === 'user' || f === 'environment')
  return known.length === 1 ? known[0] : undefined
}

/**
 * Whether a stream that resolved for `requested` actually came from the camera
 * the caller asked for.
 *
 * - No request (desktop webcam): accept.
 * - The track reports a facing and it matches: accept.
 * - The track reports a facing and it differs: reject (a front-only device
 *   opened its front camera inside camera-back).
 * - The track reports no facing: fall back to the enumerated devices' facing
 *   when any is known, else accept (laptops often report nothing).
 */
export function facingMismatch(
  requested: FacingMode | undefined,
  actual: FacingMode | undefined,
  knownDeviceFacings: readonly (FacingMode | undefined)[],
): boolean {
  if (requested === undefined) return false
  if (actual !== undefined) return actual !== requested
  const known = knownDeviceFacings.filter((f): f is FacingMode => f !== undefined)
  if (known.length === 0) return false
  return !known.includes(requested)
}
