import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
    multiThreadThroughput,
    scalingEfficiency,
    singleThreadScore,
    CPU_WORKLOADS_PER_REPEAT,
} from '../logic';

// Finding 1: the multi-thread phase scored `singleRepeats * hw` work units while
// the single-thread phase scored `singleRepeats * 3`. One `timeCpu(repeats)`
// iteration runs three workloads, so the multi-thread figure was understated 3x
// and a perfectly scaling CPU read ~0.33 efficient.
//
// worker.ts is a dedicated-thread entry point and cannot be imported under
// vitest, so its scoring call is pinned by reading the source. That is the only
// way a regression in the worker's work-unit count fails a test.

const WORKER_SOURCE = readFileSync(
    path.resolve('src/tests/benchmark/worker.ts'),
    'utf8',
);

const REPEATS = 100;
const WORKERS = 8;
/** Both phases measured over the same wall-clock window. */
const PHASE_MS = 1_000;

function expectedSingle(repeats: number, durationMs: number): number {
    return singleThreadScore(repeats * CPU_WORKLOADS_PER_REPEAT, durationMs);
}

function expectedMulti(repeats: number, workers: number, durationMs: number): number {
    return multiThreadThroughput(
        repeats * CPU_WORKLOADS_PER_REPEAT * workers,
        durationMs,
    );
}

describe('multi-thread scoring matches the single-thread phase', () => {
    it('one CPU repetition is three workloads', () => {
        expect(CPU_WORKLOADS_PER_REPEAT).toBe(3);
    });

    it('scores repeats x workloads x workers, not repeats x workers', () => {
        expect(WORKER_SOURCE).toMatch(
            /multiThreadThroughput\(\s*singleRepeats \* CPU_WORKLOADS_PER_REPEAT \* hw,/,
        );
        expect(WORKER_SOURCE).not.toMatch(/multiThreadThroughput\(\s*singleRepeats \* hw,/);
    });

    it('a linearly scaling CPU reports scaling efficiency ~1.0', () => {
        const single = expectedSingle(REPEATS, PHASE_MS);
        const multi = expectedMulti(REPEATS, WORKERS, PHASE_MS);
        expect(single).toBe(300);
        // 100 repeats x 3 workloads x 8 workers over 1 s.
        expect(multi).toBe(2_400);
        expect(scalingEfficiency(multi, single, WORKERS)).toBeCloseTo(1.0, 6);
    });

    it('scaling efficiency is 1.0 for any worker count that scales linearly', () => {
        for (const workers of [1, 2, 4, 16]) {
            const se = scalingEfficiency(
                expectedMulti(REPEATS, workers, PHASE_MS),
                expectedSingle(REPEATS, PHASE_MS),
                workers,
            );
            expect(se, `${workers} workers`).toBeCloseTo(1.0, 6);
        }
    });

    it('the old formula would read ~0.33 on the same CPU', () => {
        // The bug: multi = repeats * hw, the `* 3` missing.
        const buggy = multiThreadThroughput(REPEATS * WORKERS, PHASE_MS);
        expect(
            scalingEfficiency(buggy, expectedSingle(REPEATS, PHASE_MS), WORKERS),
        ).toBeCloseTo(1 / 3, 6);
    });
});