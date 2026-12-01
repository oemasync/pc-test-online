// Framework-free pure logic: statistics, scoring, and run-scheduler state machine.
// No Vue imports, no src/core imports.

export interface RunSummary {
  count: number;
  median: number;
  stddev: number; // sample stddev (n-1)
  min: number;
  max: number;
  partial: boolean;
}

export type SchedulerStatus = 'idle' | 'running' | 'completed' | 'aborted' | 'failed';

export interface SchedulerState {
  totalRuns: number;
  status: SchedulerStatus;
  completed: readonly number[];
  currentRun: number; // 0-based index of the in-flight run, -1 when none
  progress: number; // 0..1 overall
  error: string | null;
  abortReason: string | null;
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid]!;
  }
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

// Sample standard deviation (Bessel's correction, n-1).
// TEST-ONLY: the UI reports phaseSpread, never a standard deviation.
export function stddev(values: readonly number[]): number {
  if (values.length <= 1) {
    return 0;
  }
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  const variance =
    values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

/** TEST-ONLY: kept for the unit tests; nothing in the app reports a summary. */
export function summarizeRuns(values: readonly number[], partial = false): RunSummary {
  if (values.length === 0) {
    return { count: 0, median: 0, stddev: 0, min: 0, max: 0, partial };
  }
  const sorted = [...values].sort((a, b) => a - b);
  return {
    count: values.length,
    median: median(values),
    stddev: stddev(values),
    min: sorted[0]!,
    max: sorted[sorted.length - 1]!,
    partial,
  };
}

export function singleThreadScore(workUnits: number, durationMs: number): number {
  return workUnits / (durationMs / 1000);
}

export function multiThreadThroughput(totalWorkUnits: number, wallClockMs: number): number {
  return totalWorkUnits / (wallClockMs / 1000);
}

export function scalingEfficiency(
  multiThroughput: number,
  singleThroughput: number,
  workers: number,
): number {
  return multiThroughput / (singleThroughput * workers);
}

// Minimum measured duration before calibration switches from doubling to scaling.
export const CALIBRATION_MIN_MS = 10;

// Calibration: double until measured elapsed >= CALIBRATION_MIN_MS, then scale to target.
// Given the current repeat count, the elapsed ms for that run, and the target ms.
export function calibrateRepeats(repeats: number, elapsedMs: number, targetMs: number): number {
  const base = repeats > 0 ? repeats : 1;
  if (!Number.isFinite(elapsedMs) || elapsedMs < CALIBRATION_MIN_MS) {
    return base * 2;
  }
  const scaled = Math.ceil((targetMs / elapsedMs) * base);
  return Math.max(base, scaled);
}

export function createScheduler(totalRuns: number): SchedulerState {
  if (!Number.isInteger(totalRuns) || totalRuns < 1) {
    throw new RangeError('totalRuns must be a positive integer');
  }
  return {
    totalRuns,
    status: 'idle',
    completed: [],
    currentRun: -1,
    progress: 0,
    error: null,
    abortReason: null,
  };
}

export function startRun(state: SchedulerState): SchedulerState {
  if (state.status !== 'idle') {
    throw new Error(`cannot start run from status ${state.status}`);
  }
  if (state.completed.length >= state.totalRuns) {
    throw new Error('all runs already completed');
  }
  return {
    ...state,
    status: 'running',
    currentRun: state.completed.length,
    progress: state.completed.length / state.totalRuns,
    error: null,
  };
}

export function setRunProgress(state: SchedulerState, fraction: number): SchedulerState {
  if (state.status !== 'running') {
    return state;
  }
  const f = clamp(fraction, 0, 1);
  const progress = clamp((state.completed.length + f) / state.totalRuns, 0, 1);
  return { ...state, progress };
}

export function completeRun(state: SchedulerState, value: number): SchedulerState {
  if (state.status !== 'running') {
    throw new Error(`cannot complete run from status ${state.status}`);
  }
  const completed = [...state.completed, value];
  if (completed.length >= state.totalRuns) {
    return {
      ...state,
      status: 'completed',
      completed,
      currentRun: -1,
      progress: 1,
      error: null,
    };
  }
  return {
    ...state,
    status: 'idle',
    completed,
    currentRun: -1,
    progress: completed.length / state.totalRuns,
  };
}

export function failRun(state: SchedulerState, error: string): SchedulerState {
  if (isTerminal(state)) {
    return state;
  }
  return {
    ...state,
    status: 'failed',
    currentRun: -1,
    error,
  };
}

export function abortRun(state: SchedulerState, reason?: string): SchedulerState {
  if (isTerminal(state)) {
    return state;
  }
  return {
    ...state,
    status: 'aborted',
    currentRun: -1,
    abortReason: reason ?? null,
    progress: state.completed.length / state.totalRuns,
  };
}

export function isTerminal(state: SchedulerState): boolean {
  switch (state.status) {
    case 'completed':
    case 'aborted':
    case 'failed':
      return true;
    case 'idle':
    case 'running':
      return false;
    default: {
      const _exhaustive: never = state.status;
      return _exhaustive;
    }
  }
}

export function finalSummary(state: SchedulerState): RunSummary | null {
  if (state.status === 'idle' || state.status === 'running') {
    return null;
  }
  return summarizeRuns(state.completed, state.status !== 'completed');
}

/* ------------------------------------------------------------------ *
 * Benchmark scoring: normalised sub-scores, tiers, reference points.
 * Everything here is pure and unit-tested (see __tests__/logic.test.ts).
 * ------------------------------------------------------------------ */

export type BenchMode = 'quick' | 'standard' | 'extended';

/** Wall-clock budget the UI promises for each mode, in seconds. */
export const MODE_SECONDS: Record<BenchMode, number> = {
  quick: 15,
  standard: 45,
  extended: 90,
};

/** Scheduler iterations per mode. More iterations = tighter stability figure. */
export const MODE_RUNS: Record<BenchMode, number> = {
  quick: 2,
  standard: 3,
  extended: 5,
};

/** Timed length of one workload repetition, in ms. */
export const MODE_TARGET_MS: Record<BenchMode, number> = {
  quick: 60,
  standard: 200,
  extended: 400,
};

export interface BenchSubScores {
  cpuSingle: number;
  cpuMulti: number;
  memory: number;
  gpu: number | null;
}

/**
 * Reference machines each sub-score is normalised against. These are rough
 * guides only — NOT measured on this device — and must always be labelled
 * approximate in the UI.
 *
 * The scale is logarithmic from `floor` (0) to `desktop` (100), so a slow but
 * working machine lands in the Entry band instead of reading a flat zero:
 * a zero means "no data", never "slow".
 *
 *   floor   = 1 (any working measurement scores above zero)
 *   laptop  ≈ mid-range 2023 ultraportable
 *   desktop ≈ mid-range 2023 desktop
 *
 * The floor is 1 rather than a hardware class: a floor above the slowest real
 * measurement (a throttled single-core VM measures ~190 MOps/s multi-thread)
 * clamps that machine to 0, and a 0 score for a working measurement reads as
 * broken. 0 is reserved for "no data".
 *
 * Units: cpuSingle/cpuMulti in work-units/s, memory in GB/s, gpu in Gpx/s.
 */
export const REFERENCE_POINTS = {
  floor: { cpuSingle: 1, cpuMulti: 1, memory: 0.01, gpu: 0.01 },
  laptop: { cpuSingle: 900, cpuMulti: 6_000, memory: 12, gpu: 400 },
  desktop: { cpuSingle: 2_200, cpuMulti: 24_000, memory: 40, gpu: 2_400 },
} as const;

/**
 * Normalise a raw measurement to 0..100 on a log scale between the floor and
 * desktop reference points: 0 at the floor guide, 100 at the desktop guide.
 * Values outside the range clamp, so a very fast machine reads 100 rather
 * than >100, and a non-positive or non-finite value reads 0.
 */
export function normaliseScore(
  value: number,
  floorRef: number,
  desktopRef: number,
): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (!(desktopRef > 0) || !(floorRef > 0)) return 0;
  const lo = Math.log(floorRef);
  const hi = Math.log(desktopRef);
  if (hi === lo) return 0;
  const pos = (Math.log(value) - lo) / (hi - lo);
  return clamp(pos * 100, 0, 100);
}

/**
 * Where a reference point sits on the 0..100 scale, as a percentage. Used to
 * place the "typical laptop" / "typical desktop" markers on the comparison bar
 * so the markers and the fill share one scale. The desktop guide is the top of
 * the scale, so its marker is pulled in slightly to stay inside the track.
 */
export function referencePercent(
  key: keyof BenchSubScores,
  which: 'laptop' | 'desktop',
): number {
  const p = REFERENCE_POINTS[which][key];
  if (which === 'desktop') return 97;
  return normaliseScore(p, REFERENCE_POINTS.floor[key], REFERENCE_POINTS.desktop[key]);
}

/**
 * Overall score = weighted geometric mean of the available normalised
 * sub-scores. The geometric mean is used so a single weak area (e.g. no GPU)
 * cannot be masked by a strong one, which is what a balanced "is this PC
 * healthy" number should do.
 *
 *   overall = exp( Σ wᵢ·ln(sᵢ) / Σ wᵢ )
 *
 * Weights: CPU single 0.35, CPU multi 0.30, memory 0.20, GPU 0.15. A missing
 * sub-score (no WebGL2) is dropped and its weight is removed from the
 * denominator, so the score is computed from the remaining three.
 */
export const SCORE_WEIGHTS: Readonly<Record<keyof BenchSubScores, number>> = {
  cpuSingle: 0.35,
  cpuMulti: 0.3,
  memory: 0.2,
  gpu: 0.15,
};

export function overallScore(scores: BenchSubScores): number | null {
  const m = weightedMean(scores);
  // clamp: exp() of a log-mean can land a hair above 100 on floating point
  return m === null ? null : clamp(m, 0, 100);
}

/**
 * Unclamped weighted geometric mean. Exported so tests can compare weight
 * effects at the top of the scale, where `overallScore` saturates at 100.
 */
export function weightedMean(scores: BenchSubScores): number | null {
  let weighted = 0;
  let totalWeight = 0;
  for (const key of Object.keys(SCORE_WEIGHTS) as (keyof BenchSubScores)[]) {
    const s = scores[key];
    if (s === null || !Number.isFinite(s) || s <= 0) continue;
    const w = SCORE_WEIGHTS[key]!;
    weighted += w * Math.log(s);
    totalWeight += w;
  }
  if (totalWeight === 0) return null;
  return Math.exp(weighted / totalWeight);
}

export type BenchTier = 'entry' | 'mainstream' | 'performance' | 'enthusiast';

/**
 * Tiers on the 0..100 overall scale. Rough guides, not a certification:
 * entry = older or low-power hardware, enthusiast = high-end desktop.
 */
export const TIER_THRESHOLDS: ReadonlyArray<{ tier: BenchTier; min: number }> = [
  { tier: 'enthusiast', min: 75 },
  { tier: 'performance', min: 55 },
  { tier: 'mainstream', min: 30 },
  { tier: 'entry', min: 0 },
];

/**
 * Colour tone for a 0..100 score, using the SAME thresholds as the tier label
 * so a ring and its tier badge never disagree. A good score is never red.
 */
export type ScoreTone = 'success' | 'accent' | 'warning' | 'danger';

export function toneForScore(score: number): ScoreTone {
  if (score >= 75) return 'success';
  if (score >= 55) return 'accent';
  if (score >= 30) return 'warning';
  return 'danger';
}

/**
 * Gauge zones for a 0..100 score. KitGauge resolves the zone by the LAST match,
 * so the list must ascend: a descending list makes the 0 entry always win and
 * every ring renders red.
 */
export function scoreZones(): { from: number; tone: ScoreTone }[] {
  return [
    { from: 0, tone: 'danger' },
    { from: 30, tone: 'warning' },
    { from: 55, tone: 'accent' },
    { from: 75, tone: 'success' },
  ];
}

export function tierFor(score: number): BenchTier {
  for (const t of TIER_THRESHOLDS) {
    if (score >= t.min) return t.tier;
  }
  return 'entry';
}

/**
 * Stability of a run: the worst ±% spread across the phases that reported one.
 * null when nothing was measurable (e.g. every phase ran a single iteration).
 */
export function stabilityPercent(
  spread: Partial<Record<string, number | null>>,
): number | null {
  let worst: number | null = null;
  for (const v of Object.values(spread)) {
    if (v === null || v === undefined || !Number.isFinite(v)) continue;
    if (worst === null || v > worst) worst = v;
  }
  return worst;
}

/** A run is "stable" when its worst phase spread is within this percentage. */
export const STABILITY_LIMIT_PERCENT = 10;

export function isStable(spread: number | null): boolean {
  return spread !== null && Number.isFinite(spread) && spread <= STABILITY_LIMIT_PERCENT;
}

/** Above this run-to-run variation the passes disagree enough that the score
 *  needs a warning, not just an amber figure. */
export const VARIATION_WARN_PERCENT = 25;

export function variesAcrossPasses(spread: number | null): boolean {
  return spread !== null && Number.isFinite(spread) && spread > VARIATION_WARN_PERCENT;
}

/* ----------------------------- history ----------------------------- */

export const HISTORY_KEY = 'pc-test-online:bench-history';
export const HISTORY_LIMIT = 5;

export interface BenchHistoryEntry {
  at: number;
  mode: BenchMode;
  overall: number;
  cpuSingle: number;
  cpuMulti: number;
  memory: number;
  gpu: number | null;
  stability: number | null;
}

/** Parse untrusted localStorage JSON into a bounded, sanitised history list. */
export function parseHistory(raw: string | null): BenchHistoryEntry[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: BenchHistoryEntry[] = [];
  for (const item of parsed) {
    if (typeof item !== 'object' || item === null) continue;
    const e = item as Record<string, unknown>;
    const mode = e.mode;
    if (mode !== 'quick' && mode !== 'standard' && mode !== 'extended') continue;
    if (typeof e.at !== 'number' || !Number.isFinite(e.at)) continue;
    if (typeof e.overall !== 'number' || !Number.isFinite(e.overall)) continue;
    out.push({
      at: e.at,
      mode,
      overall: e.overall,
      cpuSingle: num(e.cpuSingle),
      cpuMulti: num(e.cpuMulti),
      memory: num(e.memory),
      gpu: typeof e.gpu === 'number' && Number.isFinite(e.gpu) ? e.gpu : null,
      stability:
        typeof e.stability === 'number' && Number.isFinite(e.stability) ? e.stability : null,
    });
  }
  // Insertion order is not chronological: a run can be prepended while an
  // older-seeded entry sits behind it, and a stored list may be in any order.
  // Every consumer (table, deltas, trend chart) needs newest first, so sort
  // here rather than in each of them.
  out.sort((a, b) => b.at - a.at);
  return out.slice(0, HISTORY_LIMIT);
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

/** Prepend an entry, drop the oldest beyond the limit, and cap the total. */
export function pushHistory(
  history: readonly BenchHistoryEntry[],
  entry: BenchHistoryEntry,
): BenchHistoryEntry[] {
  // Sorts newest first regardless of insertion order, then caps. A run whose
  // clock lands behind an existing entry must not push the newest run out.
  return [entry, ...history].sort((a, b) => b.at - a.at).slice(0, HISTORY_LIMIT);
}

/** Per-sub-score delta (current − previous) for the "compare" view. */
export interface BenchDelta {
  overall: number;
  cpuSingle: number;
  cpuMulti: number;
  memory: number;
  gpu: number | null;
}

export function compareWithPrevious(
  current: BenchHistoryEntry,
  previous: BenchHistoryEntry | undefined,
): BenchDelta | null {
  if (!previous) return null;
  return {
    overall: current.overall - previous.overall,
    cpuSingle: current.cpuSingle - previous.cpuSingle,
    cpuMulti: current.cpuMulti - previous.cpuMulti,
    memory: current.memory - previous.memory,
    gpu:
      current.gpu === null || previous.gpu === null ? null : current.gpu - previous.gpu,
  };
}

/* --------------------------- formatting ---------------------------- */

/** Fixed-locale formatters: the app is not a per-user-locale product. */
const intFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const oneFmt = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatInt(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return intFmt.format(Math.round(value));
}

export function formatOne(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return oneFmt.format(value);
}

/** Format a signed delta with a real minus sign and no "-0". */
export function formatDelta(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '—';
  const rounded = Number(value.toFixed(digits));
  if (rounded === 0) return `±${(0).toFixed(digits)}`;
  const sign = rounded > 0 ? '+' : '−';
  return `${sign}${Math.abs(rounded).toFixed(digits)}`;
}

/** mm:ss from a second count, clamped at zero. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}
