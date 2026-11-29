import { describe, expect, it } from 'vitest';

import {
    DISPLAY_COLORS,
    GRADIENT_SCREENS,
    STANDARD_REFRESH_RATES,
    UNIFORMITY_SCREENS,
    advanceColorSequence,
    buildDisplayDetails,
    colorAt,
    createColorSequenceState,
    displayCapabilityFromMediaQueries,
    estimateRefreshRate,
    formatRefresh,
    frameIntervalsFromTimestamps,
    jitterStats,
    nearestStandardRate,
    nextColorIndex,
    normalizeDevicePixelRatio,
    previousColorIndex,
    removeOutlierIntervals,
    selectColorIndex,
    steppedRampGradient,
} from '../logic';

describe('display color sequence', () => {
    it('starts on black by default', () => {
        expect(createColorSequenceState(0)).toEqual({ index: 0 });
    });

    it('exposes the nine fullscreen colors in order', () => {
        expect(DISPLAY_COLORS.map((c) => c.name)).toEqual([
            'black',
            'white',
            'red',
            'green',
            'blue',
            'gray50',
            'cyan',
            'magenta',
            'yellow',
        ]);
        expect(colorAt(1).value).toBe('#ffffff');
    });

    it('wraps forward and backward', () => {
        expect(nextColorIndex(8)).toBe(0);
        expect(previousColorIndex(0)).toBe(8);
        expect(nextColorIndex(2)).toBe(3);
    });

    it('clamps direct selection instead of wrapping', () => {
        expect(selectColorIndex(-10)).toBe(0);
        expect(selectColorIndex(2)).toBe(2);
        expect(selectColorIndex(99)).toBe(DISPLAY_COLORS.length - 1);
    });

    it('advances through keyboard/click events', () => {
        const start = createColorSequenceState(0);

        const next = advanceColorSequence(start, { type: 'next' });
        expect(next).toEqual({ index: 1 });

        const wrapped = advanceColorSequence(createColorSequenceState(8), { type: 'next' });
        expect(wrapped).toEqual({ index: 0 });

        const selected = advanceColorSequence(start, { type: 'select', index: 4 });
        expect(selected).toEqual({ index: 4 });

        const back = advanceColorSequence(selected, { type: 'previous' });
        expect(back).toEqual({ index: 3 });
    });

    it('clamps a negative start index', () => {
        expect(createColorSequenceState(-5)).toEqual({ index: 0 });
        expect(createColorSequenceState(99)).toEqual({ index: DISPLAY_COLORS.length - 1 });
    });

    it('ships the uniformity screens and gradient ramps', () => {
        expect(UNIFORMITY_SCREENS.map((s) => s.name)).toEqual(['black', 'darkGray10', 'midGray50']);
        expect(GRADIENT_SCREENS.map((g) => g.name)).toContain('stepped32');
    });
});

describe('refresh-rate estimation', () => {
    it('converts timestamps to positive intervals', () => {
        expect(frameIntervalsFromTimestamps([0, 16, 32, 32, 48])).toEqual([16, 16, 16]);
    });

    it('rejects outlier intervals and estimates 60 Hz', () => {
        const intervals = [16.6, 16.7, 16.6, 16.7, 33.3, 16.6];
        const estimate = estimateRefreshRate(intervals);

        expect(estimate.sampleCount).toBe(6);
        expect(estimate.rejectedCount).toBe(1);
        expect(estimate.medianIntervalMs).toBeCloseTo(16.65, 2);
        expect(estimate.estimatedHz).toBeCloseTo(60.06, 1);
        expect(estimate.nearestStandardHz).toBe(60);
    });

    it('returns zeroes for no valid samples', () => {
        const estimate = estimateRefreshRate([]);

        expect(estimate.sampleCount).toBe(0);
        expect(estimate.medianIntervalMs).toBe(0);
        expect(estimate.estimatedHz).toBe(0);
        expect(estimate.nearestStandardHz).toBe(24);
        expect(formatRefresh(estimate.estimatedHz)).toBe('—');
    });

    it('counts dropped frames as intervals beyond 1.5x the median', () => {
        const estimate = estimateRefreshRate([16.6, 16.6, 16.6, 16.6, 50, 16.6, 16.6]);
        expect(estimate.droppedFrames).toBe(1);
        expect(estimate.frameJitterMs).toBeGreaterThan(0);
    });

    it('estimates 50 Hz from a PAL-region frame stream', () => {
        const estimate = estimateRefreshRate([20, 20, 20, 20, 40]);
        expect(estimate.nearestStandardHz).toBe(50);
    });

    it('estimates 165 Hz when a few frames are dropped', () => {
        const estimate = estimateRefreshRate([6, 6, 6, 12, 6]);
        expect(estimate.nearestStandardHz).toBe(165);
    });

    it('maps common rates to the nearest standard rate', () => {
        expect(nearestStandardRate(143.8)).toBe(144);
        expect(nearestStandardRate(239.5)).toBe(240);
        expect(nearestStandardRate(59.94)).toBe(60);
        expect(nearestStandardRate(0)).toBe(24);
        expect(STANDARD_REFRESH_RATES).toContain(360);
    });

    // The controller's three cases: nearest is by absolute difference, so a
    // 29.9 Hz measurement is 30 Hz away, never 48.
    it('picks the nearest rate by absolute difference', () => {
        expect(nearestStandardRate(29.9)).toBe(30);
        expect(nearestStandardRate(59.8)).toBe(60);
        expect(nearestStandardRate(143)).toBe(144);
    });

    it('returns short interval lists unchanged', () => {
        expect(removeOutlierIntervals([16, 17])).toEqual([16, 17]);
    });

    it('converts an empty timestamp list', () => {
        expect(frameIntervalsFromTimestamps([])).toEqual([]);
    });

    it('removes a doubled frame without removing normal jitter', () => {
        const accepted = removeOutlierIntervals([16.0, 16.2, 16.1, 32.5, 16.3]);
        expect(accepted).toHaveLength(4);
        expect(accepted).not.toContain(32.5);
    });
});

describe('jitter statistics', () => {
    it('computes central tendency and spread', () => {
        const stats = jitterStats([10, 20, 30]);
        expect(stats.count).toBe(3);
        expect(stats.minMs).toBe(10);
        expect(stats.maxMs).toBe(30);
        expect(stats.averageMs).toBeCloseTo(20, 6);
        expect(stats.standardDeviationMs).toBeCloseTo(8.1649658, 6);
    });

    it('returns zeroed stats for no samples', () => {
        const stats = jitterStats([]);
        expect(stats.count).toBe(0);
        expect(stats.standardDeviationMs).toBe(0);
    });
});

describe('display capabilities', () => {
    it('classifies HDR and wide gamut from media-query booleans', () => {
        const capability = displayCapabilityFromMediaQueries({
            dynamicRangeHigh: true,
            colorGamutP3: true,
            colorGamutRec2020: false,
        });
        expect(capability).toEqual({ dynamicRange: 'high', colorGamut: 'p3' });
    });

    it('prefers rec2020 over p3 when both match', () => {
        const capability = displayCapabilityFromMediaQueries({
            dynamicRangeHigh: false,
            colorGamutP3: true,
            colorGamutRec2020: true,
        });
        expect(capability.colorGamut).toBe('rec2020');
    });

    it('falls back to standard sRGB', () => {
        const capability = displayCapabilityFromMediaQueries({
            dynamicRangeHigh: false,
            colorGamutP3: false,
            colorGamutRec2020: false,
        });
        expect(capability.dynamicRange).toBe('standard');
        expect(capability.colorGamut).toBe('srgb');
    });
});

describe('device pixel helpers', () => {
    it('normalizes invalid ratios to 1', () => {
        expect(normalizeDevicePixelRatio(0)).toBe(1);
        expect(normalizeDevicePixelRatio(Number.NaN)).toBe(1);
        expect(normalizeDevicePixelRatio(2)).toBe(2);
    });
});

describe('stepped ramp', () => {
    it('emits 32 hard-edged bands', () => {
        const css = steppedRampGradient(32);
        expect(css.startsWith('linear-gradient(90deg')).toBe(true);
        expect(css).toContain('rgb(255 255 255)');
        expect(css.match(/rgb\(/g)).toHaveLength(32);
    });

    it('clamps to at least two steps', () => {
        expect(steppedRampGradient(0).match(/rgb\(/g)).toHaveLength(2);
    });
});

describe('display details', () => {
    it('records refresh, jitter, capability, resolution and defect data', () => {
        const refresh = estimateRefreshRate([16.6, 16.7, 16.6, 33.3]);
        const jitter = jitterStats([16.6, 16.7, 16.6]);
        const capability = displayCapabilityFromMediaQueries({
            dynamicRangeHigh: true,
            colorGamutP3: true,
            colorGamutRec2020: false,
        });

        const details = buildDisplayDetails({
            colorsTested: 6,
            defectsFound: 2,
            defectColors: [colorAt(2), colorAt(4)],
            refresh,
            jitter,
            capability,
            devicePixelRatio: 2,
            fullscreenSupported: true,
            gradientBandingObserved: false,
            backlightBleedObserved: true,
            sharpnessDefectObserved: false,
            resolution: '2560×1440 @2x',
            hdr: true,
            gamut: 'p3',
        });

        expect(details.colorsTested).toBe(6);
        expect(details.defectsFound).toBe(2);
        expect(details.defectColors).toBe('red, blue');
        expect(details.nearestStandardRefreshRateHz).toBe(60);
        expect(details.droppedFrames).toBe(1);
        expect(details.dynamicRange).toBe('high');
        expect(details.colorGamut).toBe('p3');
        expect(details.hdr).toBe(true);
        expect(details.resolution).toBe('2560×1440 @2x');
        expect(details.devicePixelRatio).toBe(2);
        expect(details.fullscreenSupported).toBe(true);
        expect(details.backlightBleedObserved).toBe(true);
    });
});