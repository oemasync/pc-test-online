/**
 * Pure helpers for the microphone test module.
 *
 * All non-trivial computation for the module lives here: level maths in dBFS,
 * peak hold with decay, clipping *events* (not samples), the noise floor, and
 * the digital-silence detector. No Vue or DOM dependencies.
 *
 * The numbers this module reports are the ones a technician reads, so every
 * function clamps into a finite range: the UI must never render `-Infinity`,
 * `NaN` or `undefined`.
 */

/** dBFS shown for digital silence and used as the lower clamp for every level. */
export const DBFS_FLOOR = -100;
/** A sample at or above this magnitude counts as clipped. */
export const CLIP_THRESHOLD = 0.999;
/** RMS below this is treated as digital silence rather than a quiet room. */
export const DIGITAL_SILENCE_RMS = 1e-6;
/** Length of the RMS window in milliseconds (~50 ms). */
export const RMS_WINDOW_MS = 50;
/** Peak hold duration before the decay starts. */
export const PEAK_HOLD_MS = 1500;
/** Peak decay rate once the hold expires. */
export const PEAK_DECAY_DB_PER_SECOND = 20;
/** Two clipped samples closer than this belong to the same event. */
export const CLIP_REFRACTORY_MS = 100;
/**
 * A clip is a *run* of consecutive samples at or above the threshold, not a
 * single sample. Real clipping flattens the waveform for many samples; a lone
 * full-scale sample is an ADC/normalisation artefact (Chromium's fake capture
 * emits isolated ±1.0 samples), so a run shorter than this is not an event.
 */
export const CLIP_MIN_RUN = 3;
/** Noise-floor window length. */
export const NOISE_FLOOR_WINDOW_MS = 10_000;
/** Noise floor is the 10th percentile of the window RMS values. */
export const NOISE_FLOOR_PERCENTILE = 0.1;
/** Windows below this dBFS are digital silence and are ignored. */
export const NOISE_FLOOR_IGNORE_BELOW_DBFS = -99;
/** Minimum history before a noise floor is reported. */
export const NOISE_FLOOR_MIN_MS = 3_000;
/** All-zero input for this long is "no signal". */
export const DIGITAL_SILENCE_MS = 2_000;
/** A level at or above this has been seen at least once. */
export const SIGNAL_GOOD_DBFS = -30;
/** Noise floor at or below this is a clean input. */
export const NOISE_FLOOR_GOOD_DBFS = -50;
/** This many clipping events is a hard fail. */
export const CLIP_EVENTS_BAD = 3;

export interface PeakHoldState {
  readonly peak: number;
  readonly peakAt: number;
}

export interface RmsWindow {
  readonly t: number;
  readonly rms: number;
}

export interface ClipState {
  /** Number of distinct clipping events so far. */
  readonly events: number;
  /** Timestamp of the most recent clipped sample, for the refractory period. */
  readonly lastAt: number;
}

export interface NoiseFloorSample {
  readonly t: number;
  readonly dbfs: number;
}

export interface NoiseFloorState {
  /** 10th-percentile dBFS over the last 10 s, or null when unknown. */
  readonly dbfs: number | null;
  /** Milliseconds of usable (non-silent) history behind the estimate. */
  readonly spanMs: number;
}

/** Clamp a dBFS value into the finite display range. */
export function clampDbfs(value: number): number {
  if (!Number.isFinite(value)) return DBFS_FLOOR;
  return Math.min(0, Math.max(DBFS_FLOOR, value));
}

/**
 * Root-mean-square of a block of time-domain samples in [-1, 1]
 * (AnalyserNode.getFloatTimeDomainData).
 */
export function computeRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    if (sample === undefined) continue;
    sumSquares += sample * sample;
  }
  return Math.sqrt(sumSquares / samples.length);
}

/**
 * Absolute sample peak of the block (0..1). The peak readout must come from
 * this, never from the RMS: an RMS-derived "peak" reads ~9 dB below the real
 * ceiling, so a clipping signal can show a harmless peak.
 */
export function samplePeak(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    if (sample === undefined) continue;
    const magnitude = Math.abs(sample);
    if (magnitude > peak) peak = magnitude;
  }
  return peak;
}

/**
 * Convert an RMS amplitude to dBFS, clamped to [-100, 0].
 *
 * Digital silence maps to the floor (-100) rather than -Infinity so the UI can
 * always render a finite number.
 */
export function rmsToDbfs(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return DBFS_FLOOR;
  return clampDbfs(20 * Math.log10(rms));
}

/** True when the block carries no signal at all (all samples exactly zero). */
export function isDigitalSilence(samples: Float32Array): boolean {
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    if (sample === undefined) continue;
    if (sample !== 0) return false;
  }
  return true;
}

export function createPeakHoldState(): PeakHoldState {
  return { peak: DBFS_FLOOR, peakAt: 0 };
}

/**
 * Peak-hold reducer: hold for `holdMs`, then decay at `decayDbPerSecond`.
 * The held peak never falls below the current level.
 */
export function peakHoldReducer(
  state: PeakHoldState,
  levelDb: number,
  nowMs: number,
  holdMs: number = PEAK_HOLD_MS,
  decayDbPerSecond: number = PEAK_DECAY_DB_PER_SECOND,
): PeakHoldState {
  const level = clampDbfs(levelDb);
  if (level >= state.peak) {
    return { peak: level, peakAt: nowMs };
  }

  const elapsed = nowMs - state.peakAt;
  if (elapsed <= holdMs) return state;

  const decayed = state.peak - (decayDbPerSecond * (elapsed - holdMs)) / 1000;
  const next = Math.max(decayed, level);
  if (next <= level) return { peak: level, peakAt: nowMs };
  return { peak: clampDbfs(next), peakAt: state.peakAt };
}

export function createClipState(): ClipState {
  return { events: 0, lastAt: Number.NEGATIVE_INFINITY };
}

/** True when any sample in the block reaches the clipping threshold. */
export function isClipped(samples: Float32Array, threshold: number = CLIP_THRESHOLD): boolean {
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    if (sample === undefined) continue;
    if (Math.abs(sample) >= threshold) return true;
  }
  return false;
}

/**
 * True when the block contains a *sustained* clipped run: at least
 * `minRun` consecutive samples at or above the threshold. Isolated full-scale
 * samples (a single-sample normalisation spike) are not clipping.
 */
export function hasClippedRun(
  samples: Float32Array,
  minRun: number = CLIP_MIN_RUN,
  threshold: number = CLIP_THRESHOLD,
): boolean {
  let run = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    if (sample === undefined) continue;
    if (Math.abs(sample) >= threshold) {
      run += 1;
      if (run >= minRun) return true;
    } else {
      run = 0;
    }
  }
  return false;
}

/**
 * Clip-event reducer. Consecutive clipped blocks count as ONE event: a new
 * event only starts when the previous clipped sample is older than the
 * refractory period (100 ms).
 */
export function clipEventReducer(
  state: ClipState,
  clipped: boolean,
  nowMs: number,
  refractoryMs: number = CLIP_REFRACTORY_MS,
): ClipState {
  if (!clipped) return state;
  if (nowMs - state.lastAt < refractoryMs) return state;
  return { events: state.events + 1, lastAt: nowMs };
}

/**
 * Noise floor over the last 10 s of window levels: the 10th percentile of the
 * dBFS values, ignoring windows at or below -99 dBFS (digital silence).
 * Returns `dbfs: null` until 3 s of usable history exists.
 */
export function computeNoiseFloor(
  history: readonly NoiseFloorSample[],
  nowMs: number,
  windowMs: number = NOISE_FLOOR_WINDOW_MS,
  minSpanMs: number = NOISE_FLOOR_MIN_MS,
): NoiseFloorState {
  const usable = history.filter(
    (s) => nowMs - s.t <= windowMs && s.dbfs > NOISE_FLOOR_IGNORE_BELOW_DBFS,
  );
  if (usable.length === 0) return { dbfs: null, spanMs: 0 };

  let spanMs = 0;
  for (let i = 1; i < usable.length; i += 1) {
    spanMs += (usable[i] as NoiseFloorSample).t - (usable[i - 1] as NoiseFloorSample).t;
  }
  if (spanMs < minSpanMs) return { dbfs: null, spanMs };

  const sorted = usable.map((s) => s.dbfs).sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.floor(sorted.length * NOISE_FLOOR_PERCENTILE));
  return { dbfs: clampDbfs(sorted[index] as number), spanMs };
}

/**
 * True when the input has been all-zero for at least `durationMs`
 * ("is the mic muted?").
 */
export function isAudioSilent(
  history: readonly RmsWindow[],
  durationMs: number = DIGITAL_SILENCE_MS,
): boolean {
  if (history.length === 0) return false;
  const last = history[history.length - 1] as RmsWindow;
  if (last.rms > DIGITAL_SILENCE_RMS) return false;

  let firstIndex = history.length - 1;
  while (firstIndex > 0) {
    const prev = history[firstIndex - 1] as RmsWindow;
    if (prev.rms > DIGITAL_SILENCE_RMS) break;
    firstIndex -= 1;
  }
  const first = history[firstIndex] as RmsWindow;
  return last.t - first.t >= durationMs;
}

export type Verdict = 'pass' | 'warning' | 'pending';

export interface MicVerdict {
  readonly verdict: Verdict;
  /** i18n key under `tests.microphone.suggest.*`, or null when undecided. */
  readonly reasonKey: string | null;
}

/**
 * Turn the collected evidence into a suggestion, or `null` when there is not
 * enough of it yet. Never concludes a test on a single reading.
 */
export function evaluateMicVerdict(input: {
  readonly peakDbfs: number;
  readonly noiseFloorDbfs: number | null;
  readonly clipEvents: number;
  readonly hasSignal: boolean;
}): MicVerdict | null {
  if (!input.hasSignal) return null;
  if (input.clipEvents >= CLIP_EVENTS_BAD) {
    return { verdict: 'warning', reasonKey: 'tests.microphone.suggest.clipping' };
  }
  if (input.peakDbfs < SIGNAL_GOOD_DBFS) {
    return { verdict: 'warning', reasonKey: 'tests.microphone.suggest.quiet' };
  }
  if (input.noiseFloorDbfs !== null && input.noiseFloorDbfs > NOISE_FLOOR_GOOD_DBFS) {
    return { verdict: 'warning', reasonKey: 'tests.microphone.suggest.noisy' };
  }
  return { verdict: 'pass', reasonKey: 'tests.microphone.suggest.signalOk' };
}

/**
 * Map a normalised magnitude (0..1) onto the perceptual ramp
 * bg -> data-2 (cyan) -> accent (lime) -> white.
 * `stops` are RGB triples so the caller can read them from CSS tokens.
 */
export function heatColor(value: number, stops: readonly (readonly [number, number, number])[]): string {
  const v = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  if (stops.length === 0) return 'rgb(0, 0, 0)';
  if (stops.length === 1) {
    const only = stops[0] as readonly [number, number, number];
    return `rgb(${only[0]}, ${only[1]}, ${only[2]})`;
  }
  const scaled = v * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(scaled));
  const frac = scaled - index;
  const from = stops[index] as readonly [number, number, number];
  const to = stops[index + 1] as readonly [number, number, number];
  const r = Math.round(from[0] + (to[0] - from[0]) * frac);
  const g = Math.round(from[1] + (to[1] - from[1]) * frac);
  const b = Math.round(from[2] + (to[2] - from[2]) * frac);
  return `rgb(${r}, ${g}, ${b})`;
}

/** Fractional index of the FFT bin that contains `hz`, or -1 when out of range. */
export function logFrequencyToBin(hz: number, binCount: number, sampleRate: number): number {
  if (binCount <= 0 || sampleRate <= 0 || hz < 0) return -1;
  const nyquist = sampleRate / 2;
  const clamped = Math.min(nyquist, hz);
  const bin = (clamped / nyquist) * binCount;
  return Math.min(binCount - 1, Math.max(0, bin));
}

/**
 * Integer FFT bin for `hz`, or -1 when out of range. Use this to index a
 * `getByteFrequencyData` array: the fractional form above is only for
 * positioning, and `data[2.13]` is `undefined` (which silently paints the
 * background colour instead of a magnitude).
 */
export function logFrequencyBinIndex(hz: number, binCount: number, sampleRate: number): number {
  const bin = logFrequencyToBin(hz, binCount, sampleRate);
  if (bin < 0) return -1;
  return Math.min(binCount - 1, Math.max(0, Math.round(bin)));
}

/** Index of the rising zero crossing that starts a stable scope trace. */
export function risingZeroCrossing(samples: Float32Array, from: number = 0): number {
  for (let i = Math.max(1, from); i < samples.length; i += 1) {
    const prev = samples[i - 1];
    const cur = samples[i];
    if (prev === undefined || cur === undefined) break;
    if (prev <= 0 && cur > 0) return i;
  }
  return -1;
}