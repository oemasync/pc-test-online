import { describe, expect, it } from 'vitest';

import {
    CLIP_EVENTS_BAD,
    CLIP_REFRACTORY_MS,
    DBFS_FLOOR,
    NOISE_FLOOR_GOOD_DBFS,
    PEAK_HOLD_MS,
    SIGNAL_GOOD_DBFS,
    clampDbfs,
    clipEventReducer,
    computeNoiseFloor,
    computeRms,
    createClipState,
    createPeakHoldState,
    evaluateMicVerdict,
    heatColor,
    isAudioSilent,
    hasClippedRun,
    isClipped,
    isDigitalSilence,
    logFrequencyBinIndex,
    logFrequencyToBin,
    peakHoldReducer,
    risingZeroCrossing,
    rmsToDbfs,
    samplePeak,
} from '../logic';
import type { NoiseFloorSample, RmsWindow } from '../logic';

describe('clampDbfs', () => {
    it('clamps into [-100, 0]', () => {
        expect(clampDbfs(3)).toBe(0);
        expect(clampDbfs(-400)).toBe(DBFS_FLOOR);
        expect(clampDbfs(-12.5)).toBe(-12.5);
    });

    it('maps non-finite values to the floor instead of NaN or -Infinity', () => {
        expect(clampDbfs(Number.NEGATIVE_INFINITY)).toBe(DBFS_FLOOR);
        expect(clampDbfs(Number.NaN)).toBe(DBFS_FLOOR);
    });
});

describe('computeRms', () => {
    it('returns 0 for an empty input', () => {
        expect(computeRms(new Float32Array())).toBe(0);
    });

    it('returns 0 for a silent (all zero) signal', () => {
        expect(computeRms(new Float32Array([0, 0, 0, 0]))).toBe(0);
    });

    it('computes RMS for a constant amplitude', () => {
        expect(computeRms(new Float32Array([0.5, 0.5, 0.5, 0.5]))).toBeCloseTo(0.5, 10);
    });

    it('computes RMS for alternating signs', () => {
        expect(computeRms(new Float32Array([1, -1, 1, -1]))).toBeCloseTo(1, 10);
    });
});

describe('rmsToDbfs', () => {
    it('maps full scale to 0 dBFS', () => {
        expect(rmsToDbfs(1)).toBeCloseTo(0, 10);
    });

    it('maps half amplitude to about -6.02 dBFS', () => {
        expect(rmsToDbfs(0.5)).toBeCloseTo(-6.020599913, 6);
    });

    it('clamps digital silence to the -100 dBFS floor, never -Infinity', () => {
        expect(rmsToDbfs(0)).toBe(DBFS_FLOOR);
        expect(rmsToDbfs(-1)).toBe(DBFS_FLOOR);
        expect(Number.isFinite(rmsToDbfs(0))).toBe(true);
    });

    it('clamps values below the floor', () => {
        expect(rmsToDbfs(1e-9)).toBe(DBFS_FLOOR);
    });
});

describe('isDigitalSilence', () => {
    it('is true for an all-zero block', () => {
        expect(isDigitalSilence(new Float32Array([0, 0, 0]))).toBe(true);
    });

    it('is false as soon as one sample is non-zero', () => {
        expect(isDigitalSilence(new Float32Array([0, 0, 1e-9, 0]))).toBe(false);
    });

    it('is true for an empty block', () => {
        expect(isDigitalSilence(new Float32Array())).toBe(true);
    });
});

describe('peakHoldReducer', () => {
    it('starts at the floor', () => {
        expect(createPeakHoldState().peak).toBe(DBFS_FLOOR);
    });

    it('raises the peak when the level exceeds it', () => {
        const next = peakHoldReducer(createPeakHoldState(), -3, 1000);
        expect(next.peak).toBe(-3);
        expect(next.peakAt).toBe(1000);
    });

    it('holds the peak for 1.5 s by default', () => {
        const state = { peak: -3, peakAt: 1000 };
        const held = peakHoldReducer(state, -12, 1000 + PEAK_HOLD_MS);
        expect(held.peak).toBe(-3);
        expect(held.peakAt).toBe(1000);
    });

    it('decays at 20 dB/s after the hold window', () => {
        const state = { peak: 0, peakAt: 0 };
        // 1.5 s hold + 1 s of decay at 20 dB/s -> -20 dBFS
        const next = peakHoldReducer(state, -60, PEAK_HOLD_MS + 1000, PEAK_HOLD_MS, 20);
        expect(next.peak).toBeCloseTo(-20, 6);
    });

    it('never decays below the current level', () => {
        const state = { peak: 0, peakAt: 0 };
        const next = peakHoldReducer(state, -5, 10_000, PEAK_HOLD_MS, 20);
        expect(next.peak).toBe(-5);
    });

    it('restarts the hold when the level catches up', () => {
        const next = peakHoldReducer({ peak: -10, peakAt: 0 }, -2, 100);
        expect(next.peak).toBe(-2);
        expect(next.peakAt).toBe(100);
    });
});

describe('clip events', () => {
    it('counts a single clipped block as one event', () => {
        const next = clipEventReducer(createClipState(), true, 1000);
        expect(next.events).toBe(1);
        expect(next.lastAt).toBe(1000);
    });

    it('merges consecutive clipped blocks inside the refractory period', () => {
        let state = createClipState();
        state = clipEventReducer(state, true, 1000);
        state = clipEventReducer(state, true, 1050);
        state = clipEventReducer(state, true, 1090);
        expect(state.events).toBe(1);
    });

    it('starts a new event once the refractory period has passed', () => {
        let state = clipEventReducer(createClipState(), true, 1000);
        state = clipEventReducer(state, true, 1000 + CLIP_REFRACTORY_MS);
        expect(state.events).toBe(2);
    });

    it('ignores unclipped blocks', () => {
        const state = clipEventReducer(createClipState(), false, 1000);
        expect(state.events).toBe(0);
        expect(state.lastAt).toBe(Number.NEGATIVE_INFINITY);
    });

    it('treats a sample at exactly 0.999 as clipping', () => {
        expect(isClipped(new Float32Array([0.999]))).toBe(true);
        expect(isClipped(new Float32Array([-0.999]))).toBe(true);
        expect(isClipped(new Float32Array([0.9989]))).toBe(false);
    });

    it('does not count a loud but unclipped signal', () => {
        expect(isClipped(new Float32Array([0.5, -0.5, 0.9]))).toBe(false);
    });
});

describe('hasClippedRun', () => {
    it('counts a sustained run of clipped samples', () => {
        expect(hasClippedRun(new Float32Array([0.2, 1, 1, 1, 0.2]))).toBe(true);
        expect(hasClippedRun(new Float32Array([-1, -1, -1]))).toBe(true);
    });

    it('ignores isolated full-scale samples (fake-capture spikes)', () => {
        // Chromium's fake mic emits lone ±1.0 samples; those are not clipping.
        expect(hasClippedRun(new Float32Array([1, 0.1, -1, 0.1, 1]))).toBe(false);
        expect(hasClippedRun(new Float32Array([1, 1, 0.1, -1, -1]))).toBe(false);
    });

    it('honours a custom minimum run length', () => {
        const samples = new Float32Array([1, 1, 0.1]);
        expect(hasClippedRun(samples, 2)).toBe(true);
        expect(hasClippedRun(samples, 3)).toBe(false);
    });
});

describe('samplePeak', () => {
    it('returns the absolute sample ceiling, not the RMS', () => {
        const samples = new Float32Array([0.5, -0.9, 0.2]);
        expect(samplePeak(samples)).toBeCloseTo(0.9, 5);
        expect(samplePeak(samples)).toBeGreaterThan(computeRms(samples));
    });

    it('reads 0 dBFS for the fake device\'s full-scale beep', () => {
        // Measured in Chromium with --use-fake-device-for-media-stream: the
        // simulated beep really reaches |sample| = 1.0, so a 0 dBFS peak
        // with zero clip events is the true reading, not a bug.
        const beep = new Float32Array([0.5, -1, 0.25]);
        expect(samplePeak(beep)).toBe(1);
        expect(rmsToDbfs(samplePeak(beep))).toBe(0);
    });

    it('is 0 for silence and never negative', () => {
        expect(samplePeak(new Float32Array([0, 0, 0]))).toBe(0);
        expect(samplePeak(new Float32Array([]))).toBe(0);
    });
});

describe('computeNoiseFloor', () => {
    const samples = (count: number, dbfs: number, stepMs: number, startMs = 0): NoiseFloorSample[] =>
        Array.from({ length: count }, (_, i) => ({ t: startMs + i * stepMs, dbfs }));

    it('returns null with no history', () => {
        expect(computeNoiseFloor([], 5000).dbfs).toBeNull();
    });

    it('returns null until 3 s of usable data exists', () => {
        const history = samples(20, -60, 100); // 1.9 s span
        expect(computeNoiseFloor(history, 2000).dbfs).toBeNull();
    });

    it('reports the 10th percentile after 3 s', () => {
        const history = samples(40, -60, 100); // 3.9 s span
        const state = computeNoiseFloor(history, 4000);
        expect(state.dbfs).toBeCloseTo(-60, 6);
        expect(state.spanMs).toBeGreaterThanOrEqual(3000);
    });

    it('ignores digital-silence windows below -99 dBFS', () => {
        const quiet = samples(10, DBFS_FLOOR, 100, 0);
        const room = samples(40, -55, 100, 1000); // 3.9 s span of usable data
        const state = computeNoiseFloor([...quiet, ...room], 5000);
        expect(state.dbfs).toBeCloseTo(-55, 6);
    });

    it('only considers the last 10 s', () => {
        const old = samples(50, -30, 100, 0); // 0..4.9 s, outside a 10 s window at 20 s
        const recent = samples(40, -70, 100, 16_000);
        const state = computeNoiseFloor([...old, ...recent], 20_000);
        expect(state.dbfs).toBeCloseTo(-70, 6);
    });

    it('returns null when every window is digital silence', () => {
        const history = samples(60, DBFS_FLOOR, 100);
        expect(computeNoiseFloor(history, 6000).dbfs).toBeNull();
    });
});

describe('isAudioSilent', () => {
    const win = (t: number, rms: number): RmsWindow => ({ t, rms });

    it('is false with no history', () => {
        expect(isAudioSilent([])).toBe(false);
    });

    it('is false while the signal is present', () => {
        const history = [win(0, 0.2), win(500, 0.3), win(3000, 0.25)];
        expect(isAudioSilent(history)).toBe(false);
    });

    it('is true after 2 s of all-zero input', () => {
        const history = [win(0, 0.4), win(1000, 0), win(3000, 0)];
        expect(isAudioSilent(history)).toBe(true);
    });

    it('is false before 2 s of zeros', () => {
        const history = [win(0, 0.4), win(1000, 0), win(1500, 0)];
        expect(isAudioSilent(history)).toBe(false);
    });

    it('restarts the run after a non-silent window', () => {
        const history = [win(0, 0), win(1000, 0.4), win(2000, 0), win(3000, 0)];
        expect(isAudioSilent(history)).toBe(false);
    });
});

describe('evaluateMicVerdict', () => {
    it('returns null without signal', () => {
        expect(
            evaluateMicVerdict({ peakDbfs: -20, noiseFloorDbfs: -60, clipEvents: 0, hasSignal: false }),
        ).toBeNull();
    });

    it('passes a clear, quiet input', () => {
        const verdict = evaluateMicVerdict({
            peakDbfs: -12,
            noiseFloorDbfs: -65,
            clipEvents: 0,
            hasSignal: true,
        });
        expect(verdict).toEqual({ verdict: 'pass', reasonKey: 'tests.microphone.suggest.signalOk' });
    });

    it('warns about clipping at 3 events', () => {
        const verdict = evaluateMicVerdict({
            peakDbfs: 0,
            noiseFloorDbfs: -60,
            clipEvents: CLIP_EVENTS_BAD,
            hasSignal: true,
        });
        expect(verdict?.verdict).toBe('warning');
        expect(verdict?.reasonKey).toBe('tests.microphone.suggest.clipping');
    });

    it('warns when the signal never rises above -30 dBFS', () => {
        const verdict = evaluateMicVerdict({
            peakDbfs: SIGNAL_GOOD_DBFS - 1,
            noiseFloorDbfs: -60,
            clipEvents: 0,
            hasSignal: true,
        });
        expect(verdict?.reasonKey).toBe('tests.microphone.suggest.quiet');
    });

    it('warns when the noise floor is above -50 dBFS', () => {
        const verdict = evaluateMicVerdict({
            peakDbfs: -10,
            noiseFloorDbfs: NOISE_FLOOR_GOOD_DBFS + 1,
            clipEvents: 0,
            hasSignal: true,
        });
        expect(verdict?.reasonKey).toBe('tests.microphone.suggest.noisy');
    });

    it('passes while the noise floor is still unknown', () => {
        const verdict = evaluateMicVerdict({
            peakDbfs: -10,
            noiseFloorDbfs: null,
            clipEvents: 0,
            hasSignal: true,
        });
        expect(verdict?.verdict).toBe('pass');
    });
});

describe('heatColor', () => {
    const stops: Array<[number, number, number]> = [
        [0, 0, 0],
        [255, 255, 255],
    ];

    it('maps 0 to the first stop', () => {
        expect(heatColor(0, stops)).toBe('rgb(0, 0, 0)');
    });

    it('maps 1 to the last stop', () => {
        expect(heatColor(1, stops)).toBe('rgb(255, 255, 255)');
    });

    it('interpolates in between', () => {
        expect(heatColor(0.5, stops)).toBe('rgb(128, 128, 128)');
    });

    it('clamps out-of-range and non-finite input', () => {
        expect(heatColor(5, stops)).toBe('rgb(255, 255, 255)');
        expect(heatColor(Number.NaN, stops)).toBe('rgb(0, 0, 0)');
    });

    it('survives an empty ramp', () => {
        expect(heatColor(0.5, [])).toBe('rgb(0, 0, 0)');
    });
});

describe('logFrequencyBinIndex', () => {
    it('returns an integer index that can address a byte array', () => {
        const bin = logFrequencyBinIndex(1000, 1024, 48_000);
        expect(Number.isInteger(bin)).toBe(true);
        expect(bin).toBeGreaterThanOrEqual(0);
        expect(bin).toBeLessThan(1024);
    });

    it('is -1 out of range so callers can skip the row', () => {
        expect(logFrequencyBinIndex(-5, 1024, 48_000)).toBe(-1);
        expect(logFrequencyBinIndex(1000, 0, 48_000)).toBe(-1);
    });

    it('never yields a fractional index (the empty-canvas bug)', () => {
        for (const hz of [50, 100, 440, 1000, 5000, 16000]) {
            expect(Number.isInteger(logFrequencyBinIndex(hz, 1024, 48_000))).toBe(true);
        }
    });
});

describe('logFrequencyToBin', () => {
    it('maps 0 Hz to bin 0', () => {
        expect(logFrequencyToBin(0, 1024, 48_000)).toBe(0);
    });

    it('maps a low frequency to a fractional bin near zero', () => {
        expect(logFrequencyToBin(1, 1024, 48_000)).toBeCloseTo(0.0427, 3);
    });

    it('maps Nyquist to the last bin', () => {
        expect(logFrequencyToBin(24_000, 1024, 48_000)).toBe(1023);
    });

    it('clamps above Nyquist', () => {
        expect(logFrequencyToBin(96_000, 1024, 48_000)).toBe(1023);
    });

    it('returns -1 for invalid input', () => {
        expect(logFrequencyToBin(440, 0, 48_000)).toBe(-1);
        expect(logFrequencyToBin(-1, 1024, 48_000)).toBe(-1);
    });
});

describe('risingZeroCrossing', () => {
    it('finds the first rising crossing', () => {
        const samples = new Float32Array([0, -0.5, -0.2, 0.1, 0.4, -0.1, 0.2]);
        expect(risingZeroCrossing(samples)).toBe(3);
    });

    it('returns -1 when there is no crossing', () => {
        expect(risingZeroCrossing(new Float32Array([0.1, 0.2, 0.3]))).toBe(-1);
    });

    it('honours a start offset', () => {
        const samples = new Float32Array([0, -0.5, 0.1, -0.2, 0.3]);
        expect(risingZeroCrossing(samples, 3)).toBe(4);
    });
});