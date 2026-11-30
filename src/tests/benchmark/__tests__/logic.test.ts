import { describe, it, expect } from 'vitest';
import {
  median,
  stddev,
  summarizeRuns,
  singleThreadScore,
  multiThreadThroughput,
  scalingEfficiency,
  calibrateRepeats,
  createScheduler,
  startRun,
  setRunProgress,
  completeRun,
  failRun,
  abortRun,
  isTerminal,
  finalSummary,
  MODE_SECONDS,
  MODE_RUNS,
  MODE_TARGET_MS,
  normaliseScore,
  toneForScore,
  overallScore,
  weightedMean,
  tierFor,
  TIER_THRESHOLDS,
  stabilityPercent,
  isStable,
  parseHistory,
  pushHistory,
  compareWithPrevious,
  HISTORY_LIMIT,
  REFERENCE_POINTS,
  referencePercent,
  SCORE_WEIGHTS,
  formatInt,
  formatOne,
  formatDelta,
  formatClock,
  type BenchHistoryEntry,
} from '../logic';

describe('median', () => {
  it('returns 0 for empty', () => {
    expect(median([])).toBe(0);
  });
  it('middle value for odd count', () => {
    expect(median([1, 2, 3])).toBe(2);
  });
  it('average of two middle for even count', () => {
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });
  it('does not mutate input', () => {
    const input = [3, 1, 2];
    median(input);
    expect(input).toEqual([3, 1, 2]);
  });
});

describe('stddev', () => {
  it('returns 0 for 0 or 1 values', () => {
    expect(stddev([])).toBe(0);
    expect(stddev([5])).toBe(0);
  });
  it('computes sample stddev', () => {
    expect(stddev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.1380899353, 5);
  });
});

describe('summarizeRuns', () => {
  it('empty summary is not partial', () => {
    expect(summarizeRuns([])).toMatchObject({ count: 0, partial: false });
  });
  it('summarizes noisy timings', () => {
    const noisy = [10.2, 9.8, 10.1, 9.9, 10.0, 10.3, 9.7];
    const s = summarizeRuns(noisy);
    expect(s.count).toBe(7);
    expect(s.median).toBeCloseTo(10.0, 5);
    expect(s.stddev).toBeGreaterThan(0);
    expect(s.min).toBeLessThanOrEqual(s.median);
    expect(s.max).toBeGreaterThanOrEqual(s.median);
    expect(s.partial).toBe(false);
  });
});

describe('scoring', () => {
  it('singleThreadScore is work units per second', () => {
    expect(singleThreadScore(1000, 2000)).toBeCloseTo(500, 5);
  });
  it('multiThreadThroughput is total work per second', () => {
    expect(multiThreadThroughput(4000, 1000)).toBeCloseTo(4000, 5);
  });
  it('scalingEfficiency is multi / (single * workers)', () => {
    expect(scalingEfficiency(4000, 1000, 4)).toBeCloseTo(1, 5);
  });
  it('scalingEfficiency divides through', () => {
    expect(scalingEfficiency(10, 2, 4)).toBeCloseTo(1.25, 5);
  });
});

describe('calibration', () => {
  it('doubles on 0 ms', () => {
    expect(calibrateRepeats(1, 0, 200)).toBe(2);
  });
  it('doubles on sub-resolution', () => {
    expect(calibrateRepeats(4, 5, 200)).toBe(8);
  });
  it('scales once measurable', () => {
    expect(calibrateRepeats(8, 16, 200)).toBe(Math.max(8, Math.ceil((200 / 16) * 8)));
  });
});

describe('scheduler', () => {
  it('creates idle scheduler', () => {
    const s = createScheduler(3);
    expect(s.status).toBe('idle');
    expect(s.totalRuns).toBe(3);
    expect(s.completed).toEqual([]);
    expect(s.progress).toBe(0);
  });

  it('rejects invalid totalRuns', () => {
    expect(() => createScheduler(0)).toThrow(RangeError);
  });

  it('startRun only from idle', () => {
    const s = createScheduler(2);
    const r = startRun(s);
    expect(r.status).toBe('running');
    expect(() => startRun(r)).toThrow();
  });

  it('completeRun accumulates and finishes', () => {
    let s = createScheduler(2);
    s = startRun(s);
    s = completeRun(s, 5);
    expect(s.status).toBe('idle');
    expect(s.completed).toEqual([5]);
    expect(s.progress).toBe(0.5);
    s = startRun(s);
    s = completeRun(s, 7);
    expect(s.status).toBe('completed');
    expect(s.completed).toEqual([5, 7]);
    expect(s.progress).toBe(1);
    expect(isTerminal(s)).toBe(true);
  });

  it('finalSummary after completion not partial', () => {
    let s = createScheduler(2);
    s = startRun(s);
    s = completeRun(s, 5);
    s = startRun(s);
    s = completeRun(s, 7);
    const fs = finalSummary(s);
    expect(fs).not.toBeNull();
    expect(fs!.median).toBe(6);
    expect(fs!.stddev).toBeCloseTo(Math.sqrt(2), 5);
    expect(fs!.partial).toBe(false);
  });

  it('setRunProgress updates within-run progress', () => {
    let s = createScheduler(2);
    s = startRun(s);
    s = setRunProgress(s, 0.25);
    expect(s.progress).toBeCloseTo(0.125, 5);
    s = setRunProgress(s, 1.5);
    expect(s.progress).toBeCloseTo(0.5, 5);
  });

  it('setRunProgress is no-op when not running', () => {
    const s = createScheduler(2);
    const s2 = setRunProgress(s, 0.5);
    expect(s2).toBe(s);
  });

  it('failRun marks failed; terminal unchanged on repeat', () => {
    let s = createScheduler(2);
    s = startRun(s);
    s = failRun(s, 'boom');
    expect(s.status).toBe('failed');
    expect(s.error).toBe('boom');
    const again = failRun(s, 'again');
    expect(again).toBe(s);
    expect(isTerminal(s)).toBe(true);
  });

  it('abortRun marks aborted and partial summary', () => {
    let s = createScheduler(3);
    s = startRun(s);
    s = completeRun(s, 9);
    s = abortRun(s, 'user');
    expect(s.status).toBe('aborted');
    expect(s.completed).toEqual([9]);
    expect(s.abortReason).toBe('user');
    expect(s.progress).toBeCloseTo(1 / 3, 5);
    const fs = finalSummary(s);
    expect(fs).not.toBeNull();
    expect(fs!.partial).toBe(true);
  });

  it('abortRun on terminal returns unchanged', () => {
    let s = createScheduler(1);
    s = startRun(s);
    s = completeRun(s, 1);
    const again = abortRun(s, 'x');
    expect(again).toBe(s);
  });

  it('finalSummary null while idle', () => {
    expect(finalSummary(createScheduler(2))).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* Wave-3 scoring, tiers, references, history, formatting             */
/* ------------------------------------------------------------------ */

describe('mode budgets', () => {
  it('quick is the shortest and extended the longest', () => {
    expect(MODE_SECONDS.quick).toBeLessThan(MODE_SECONDS.standard);
    expect(MODE_SECONDS.standard).toBeLessThan(MODE_SECONDS.extended);
    expect(MODE_RUNS.quick).toBeLessThan(MODE_RUNS.standard);
    expect(MODE_RUNS.standard).toBeLessThan(MODE_RUNS.extended);
  });

  it('every mode has a positive target duration', () => {
    for (const m of ['quick', 'standard', 'extended'] as const) {
      expect(MODE_TARGET_MS[m]).toBeGreaterThan(0);
    }
  });
});

describe('normaliseScore', () => {
  it('is 0 at and below the floor reference', () => {
    expect(normaliseScore(1, 1, 2200)).toBeCloseTo(0, 6);
    expect(normaliseScore(0.5, 1, 2200)).toBe(0);
  });

  it('is 100 at and above the desktop reference', () => {
    expect(normaliseScore(2200, 1, 2200)).toBeCloseTo(100, 6);
    expect(normaliseScore(99999, 1, 2200)).toBe(100);
  });

  it('is the log midpoint at the geometric mean of the references', () => {
    const mid = Math.sqrt(1 * 2200);
    expect(normaliseScore(mid, 1, 2200)).toBeCloseTo(50, 6);
  });

  it('clamps junk input to 0', () => {
    expect(normaliseScore(Number.NaN, 1, 2200)).toBe(0);
    expect(normaliseScore(-5, 1, 2200)).toBe(0);
    expect(normaliseScore(Infinity, 1, 2200)).toBe(0);
  });

  it('returns 0 for a degenerate reference range', () => {
    expect(normaliseScore(10, 0, 0)).toBe(0);
    expect(normaliseScore(10, 500, 500)).toBe(0);
  });

  it('is monotonic in the raw value', () => {
    let prev = -1;
    for (const v of [200, 400, 800, 1600, 3200]) {
      const n = normaliseScore(v, 1, 2200);
      expect(n).toBeGreaterThanOrEqual(prev);
      prev = n;
    }
  });

  it('maps each reference point to its documented score', () => {
    for (const k of ['cpuSingle', 'cpuMulti', 'memory', 'gpu'] as const) {
      // floor -> 0, desktop -> 100, and the laptop guide strictly between.
      expect(normaliseScore(REFERENCE_POINTS.floor[k], REFERENCE_POINTS.floor[k], REFERENCE_POINTS.desktop[k])).toBeCloseTo(0, 6);
      expect(normaliseScore(REFERENCE_POINTS.desktop[k], REFERENCE_POINTS.floor[k], REFERENCE_POINTS.desktop[k])).toBeCloseTo(100, 6);
      const laptop = normaliseScore(REFERENCE_POINTS.laptop[k], REFERENCE_POINTS.floor[k], REFERENCE_POINTS.desktop[k]);
      expect(laptop).toBeGreaterThan(0);
      expect(laptop).toBeLessThan(100);
    }
  });

  it('gives a 1-core multi-thread result a non-zero score', () => {
    // A single-threaded container measures multi-thread ~= single-thread. That
    // is a working measurement and must not read 0.
    const single = 352;
    const multi1Core = 193;
    const multiScore = normaliseScore(
      multi1Core,
      REFERENCE_POINTS.floor.cpuMulti,
      REFERENCE_POINTS.desktop.cpuMulti,
    );
    expect(multiScore).toBeGreaterThan(0);
    // And it is in the same ballpark as the single-thread score, not a zero.
    const singleScore = normaliseScore(
      single,
      REFERENCE_POINTS.floor.cpuSingle,
      REFERENCE_POINTS.desktop.cpuSingle,
    );
    expect(multiScore).toBeGreaterThan(singleScore * 0.3);
  });

  it('keeps a slow but working machine off zero', () => {
    const above = normaliseScore(
      REFERENCE_POINTS.floor.cpuSingle * 4,
      REFERENCE_POINTS.floor.cpuSingle,
      REFERENCE_POINTS.desktop.cpuSingle,
    );
    expect(above).toBeGreaterThan(0);
  });
});

describe('referencePercent', () => {
  it('places the desktop guide just inside the top of the track', () => {
    for (const k of ['cpuSingle', 'cpuMulti', 'memory', 'gpu'] as const) {
      expect(referencePercent(k, 'desktop')).toBe(97);
    }
  });

  it('places the laptop guide strictly between the floor and the desktop guide', () => {
    for (const k of ['cpuSingle', 'cpuMulti', 'memory', 'gpu'] as const) {
      const pct = referencePercent(k, 'laptop');
      expect(pct).toBeGreaterThan(0);
      expect(pct).toBeLessThan(97);
    }
  });

  it('orders the guides laptop before desktop in every phase', () => {
    for (const k of ['cpuSingle', 'cpuMulti', 'memory', 'gpu'] as const) {
      expect(referencePercent(k, 'laptop')).toBeLessThan(referencePercent(k, 'desktop'));
    }
  });
});

describe('overallScore', () => {
  it('is the weighted geometric mean of the four sub-scores', () => {
    const s = { cpuSingle: 50, cpuMulti: 50, memory: 50, gpu: 50 };
    expect(overallScore(s)).toBeCloseTo(50, 6);
  });

  it('weights CPU single-thread above GPU', () => {
    const a = overallScore({ cpuSingle: 100, cpuMulti: 0, memory: 0, gpu: 0 })!;
    const b = overallScore({ cpuSingle: 0, cpuMulti: 0, memory: 0, gpu: 100 })!;
    // both clamp at the top of the scale, so compare unclamped positions instead
    // A single sub-score alone normalises to the same value whatever its weight,
    // so compare two mixes: the one that puts the stronger score on the heavier
    // weight must come out ahead.
    const aMix = weightedMean({ cpuSingle: 90, cpuMulti: 20, memory: 20, gpu: 20 })!;
    const bMix = weightedMean({ cpuSingle: 20, cpuMulti: 20, memory: 20, gpu: 90 })!;
    expect(a).toBeGreaterThanOrEqual(b);
    expect(aMix).toBeGreaterThan(bMix);
  });

  it('drops a missing sub-score and renormalises the weights', () => {
    const withGpu = overallScore({ cpuSingle: 64, cpuMulti: 64, memory: 64, gpu: 64 })!;
    const noGpu = overallScore({ cpuSingle: 64, cpuMulti: 64, memory: 64, gpu: null })!;
    expect(noGpu).toBeCloseTo(withGpu, 6);
  });

  it('changes when the remaining three change (GPU absent)', () => {
    const low = overallScore({ cpuSingle: 10, cpuMulti: 10, memory: 10, gpu: null })!;
    const high = overallScore({ cpuSingle: 90, cpuMulti: 90, memory: 90, gpu: null })!;
    expect(high).toBeGreaterThan(low);
  });

  it('is null when nothing is measurable', () => {
    expect(overallScore({ cpuSingle: 0, cpuMulti: 0, memory: 0, gpu: null })).toBeNull();
  });

  it('never exceeds 100 for in-range inputs', () => {
    const s = overallScore({ cpuSingle: 100, cpuMulti: 100, memory: 100, gpu: 100 })!;
    expect(s).toBeLessThanOrEqual(100);
    expect(s).toBeGreaterThan(99);
  });

  it('a single weak area drags the geometric mean below the arithmetic mean', () => {
    const s = { cpuSingle: 10, cpuMulti: 100, memory: 100, gpu: 100 };
    const geo = overallScore(s)!;
    const arith = (10 + 100 + 100 + 100) / 4;
    expect(geo).toBeLessThan(arith);
  });
});

describe('tierFor', () => {
  it('maps score ranges to tiers', () => {
    expect(tierFor(100)).toBe('enthusiast');
    expect(tierFor(75)).toBe('enthusiast');
    expect(tierFor(74.9)).toBe('performance');
    expect(tierFor(55)).toBe('performance');
    expect(tierFor(54.9)).toBe('mainstream');
    expect(tierFor(30)).toBe('mainstream');
    expect(tierFor(29.9)).toBe('entry');
    expect(tierFor(0)).toBe('entry');
  });

  it('thresholds are ordered and contiguous from zero', () => {
    expect(TIER_THRESHOLDS[TIER_THRESHOLDS.length - 1]!.min).toBe(0);
    for (let i = 1; i < TIER_THRESHOLDS.length; i += 1) {
      expect(TIER_THRESHOLDS[i - 1]!.min).toBeGreaterThan(TIER_THRESHOLDS[i]!.min);
    }
  });
});

describe('stabilityPercent', () => {
  it('returns the worst phase spread', () => {
    expect(stabilityPercent({ a: 1.5, b: 4.2, c: 0.4 })).toBeCloseTo(4.2, 6);
  });

  it('ignores null and non-finite entries', () => {
    expect(stabilityPercent({ a: null, b: 3, c: Number.NaN })).toBe(3);
  });

  it('is null when no phase reported', () => {
    expect(stabilityPercent({ a: null, b: null })).toBeNull();
    expect(stabilityPercent({})).toBeNull();
  });
});

describe('isStable', () => {
  it('accepts spreads within ±10%', () => {
    expect(isStable(0)).toBe(true);
    expect(isStable(10)).toBe(true);
    expect(isStable(9.99)).toBe(true);
  });

  it('rejects spreads beyond ±10% and unknown', () => {
    expect(isStable(10.01)).toBe(false);
    expect(isStable(45)).toBe(false);
    expect(isStable(null)).toBe(false);
  });
});

describe('history', () => {
  const entry = (over: number, at = 1_700_000_000_000): BenchHistoryEntry => ({
    at,
    mode: 'quick',
    overall: over,
    cpuSingle: 40,
    cpuMulti: 50,
    memory: 60,
    gpu: 70,
    stability: 2,
  });

  it('parses a valid list and caps it at five', () => {
    const raw = JSON.stringify([entry(1), entry(2), entry(3), entry(4), entry(5), entry(6)]);
    const parsed = parseHistory(raw);
    expect(parsed).toHaveLength(HISTORY_LIMIT);
    expect(parsed[0]!.overall).toBe(1);
  });

  it('drops malformed entries instead of throwing', () => {
    const raw = JSON.stringify([
      { mode: 'nope', at: 1, overall: 2 },
      { mode: 'quick', at: 'x', overall: 2 },
      entry(9),
    ]);
    const parsed = parseHistory(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]!.overall).toBe(9);
  });

  it('returns [] for null, empty or non-JSON input', () => {
    expect(parseHistory(null)).toEqual([]);
    expect(parseHistory('')).toEqual([]);
    expect(parseHistory('{not json')).toEqual([]);
    expect(parseHistory('{"a":1}')).toEqual([]);
  });

  it('pushHistory orders by time and drops the oldest beyond the limit', () => {
    // entry(over, at): the second argument is the timestamp.
    const start = [entry(1, 1), entry(2, 2)];
    const next = pushHistory(start, entry(3, 3));
    expect(next.map(e => e.overall)).toEqual([3, 2, 1]);
    const full = pushHistory(
      [entry(1, 1), entry(2, 2), entry(3, 3), entry(4, 4), entry(5, 5)],
      entry(6, 6),
    );
    expect(full).toHaveLength(5);
    expect(full[0]!.overall).toBe(6);
    // 1 is the oldest timestamp, so it is the one dropped.
    expect(full[4]!.overall).toBe(2);
  });

  it('compareWithPrevious is null without a previous run', () => {
    expect(compareWithPrevious(entry(5), undefined)).toBeNull();
  });

  it('compareWithPrevious reports per-sub-score deltas', () => {
    const cur: BenchHistoryEntry = { ...entry(50), cpuSingle: 55, memory: 40, gpu: null };
    const prev: BenchHistoryEntry = { ...entry(40), cpuSingle: 50, memory: 45, gpu: 70 };
    const d = compareWithPrevious(cur, prev)!;
    expect(d.overall).toBe(10);
    expect(d.cpuSingle).toBe(5);
    expect(d.cpuMulti).toBe(0);
    expect(d.memory).toBe(-5);
    expect(d.gpu).toBeNull();
  });
});

describe('formatting', () => {
  it('formats integers with grouping and falls back to an em dash', () => {
    expect(formatInt(1234567)).toBe('1,234,567');
    expect(formatInt(Number.NaN)).toBe('—');
    expect(formatInt(Infinity)).toBe('—');
  });

  it('formats one decimal', () => {
    expect(formatOne(18.25)).toBe('18.3');
    expect(formatOne(Number.NaN)).toBe('—');
  });

  it('formats signed deltas without negative zero', () => {
    expect(formatDelta(1.24)).toBe('+1.2');
    expect(formatDelta(-1.24)).toBe('−1.2');
    expect(formatDelta(0.001)).toBe('±0.0');
    expect(formatDelta(2, 0)).toBe('+2');
    expect(formatDelta(Number.NaN)).toBe('—');
  });

  it('formats a clock as m:ss and clamps negatives', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(600)).toBe('10:00');
    expect(formatClock(-30)).toBe('0:00');
    expect(formatClock(Number.NaN)).toBe('0:00');
  });
});


describe('documented reference points and weights', () => {
  it('the desktop reference is faster than the laptop reference in every phase', () => {
    for (const k of ['cpuSingle', 'cpuMulti', 'memory', 'gpu'] as const) {
      expect(REFERENCE_POINTS.desktop[k]).toBeGreaterThan(REFERENCE_POINTS.laptop[k]);
      expect(REFERENCE_POINTS.laptop[k]).toBeGreaterThan(REFERENCE_POINTS.floor[k]);
    }
  });

  it('score weights sum to 1', () => {
    const total = Object.values(SCORE_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1, 6);
  });

  it('the stability limit is the documented ±10%', () => {
    expect(isStable(10)).toBe(true);
    expect(isStable(11)).toBe(false);
  });
});

describe('toneForScore (B3: colour follows the tier thresholds)', () => {
  it('is success at enthusiast, accent at performance, warning at mainstream, danger at entry', () => {
    expect(toneForScore(100)).toBe('success')
    expect(toneForScore(75)).toBe('success')
    expect(toneForScore(74)).toBe('accent')
    expect(toneForScore(55)).toBe('accent')
    expect(toneForScore(54)).toBe('warning')
    expect(toneForScore(30)).toBe('warning')
    expect(toneForScore(29)).toBe('danger')
    expect(toneForScore(0)).toBe('danger')
  })

  it('never returns danger for a score that has a passing tier', () => {
    for (const t of TIER_THRESHOLDS) {
      if (t.tier === 'entry') continue
      expect(toneForScore(t.min)).not.toBe('danger')
    }
  })

  it('agrees with the tier label at every threshold', () => {
    // The ring colour and the tier badge must never contradict each other.
    expect(toneForScore(87)).toBe('success') // Enthusiast
    expect(toneForScore(60)).toBe('accent') // Performance
    expect(toneForScore(35)).toBe('warning') // Mainstream
    expect(toneForScore(10)).toBe('danger') // Entry
  })
})

describe('history ordering (L1)', () => {
  const entry = (at: number, overall: number) => ({
    at, mode: 'quick' as const, overall,
    cpuSingle: overall - 4, cpuMulti: overall + 3, memory: overall - 2,
    gpu: overall + 1, stability: 2.4,
  })

  it('sorts parsed history newest first regardless of stored order', () => {
    const stored = [entry(3000, 30), entry(1000, 10), entry(2000, 20)]
    const parsed = parseHistory(JSON.stringify(stored))
    expect(parsed.map(e => e.at)).toEqual([3000, 2000, 1000])
    expect(parsed.map(e => e.overall)).toEqual([30, 20, 10])
  })

  it('keeps the newest five when the stored list is unordered', () => {
    const stored = [entry(1000, 10), entry(5000, 50), entry(3000, 30), entry(2000, 20), entry(4000, 40), entry(6000, 60)]
    const parsed = parseHistory(JSON.stringify(stored))
    expect(parsed.map(e => e.at)).toEqual([6000, 5000, 4000, 3000, 2000])
  })

  it('pushHistory inserts by time, not by arrival', () => {
    const existing = [entry(3000, 30), entry(2000, 20), entry(1000, 10)]
    // A run whose clock lands behind the newest must not displace it.
    const pushed = pushHistory(existing, entry(2500, 25))
    expect(pushed.map(e => e.at)).toEqual([3000, 2500, 2000, 1000])
    expect(pushed[0]!.overall).toBe(30)
  })

  it('caps at five after sorting, keeping the newest', () => {
    let list: BenchHistoryEntry[] = []
    for (const at of [1000, 5000, 3000, 2000, 4000, 6000]) list = pushHistory(list, entry(at, at / 100))
    expect(list.map(e => e.at)).toEqual([6000, 5000, 4000, 3000, 2000])
  })
})
