import { describe, expect, it } from 'vitest';
import type { StickPoint } from '../logic';
import {
    CONTROLLER_LAYOUT,
    DEADZONE_PRESETS,
    FACE_BUTTONS,
    FACE_CENTRES,
    STANDARD_BUTTON_COUNT,
    applyDeadzone,
    buttonCoverage,
    buttonCoverageReducer,
    circularityError,
    circularityReach,
    createCoverage,
    createTriggerRange,
    detectStickDrift,
    driftPercent,
    driftTone,
    estimatePollingHz,
    evaluateVerdict,
    faceButtonAt,
    faceButtonByIndex,
    rotationPolygon,
    sampledSectors,
    stickOffset,
    pushStickSample,
    MAX_STICK_SAMPLES,
    triggerPeak,
    triggerRangeReducer,
    triggerSpanLabel,
} from '../logic';

describe('applyDeadzone', () => {
    it('returns zero inside the deadzone', () => {
        expect(applyDeadzone(0.05, 0.1)).toBe(0);
        expect(applyDeadzone(-0.05, 0.1)).toBe(0);
    });

    it('preserves values outside the deadzone', () => {
        expect(applyDeadzone(0.5, 0.1)).toBe(0.5);
        expect(applyDeadzone(-0.5, 0.1)).toBe(-0.5);
    });
});

describe('stickOffset', () => {
    it('computes the Euclidean offset', () => {
        expect(stickOffset(3, 4)).toBe(5);
    });

    it('treats non-finite input as zero', () => {
        expect(stickOffset(Number.NaN, Number.POSITIVE_INFINITY)).toBe(0);
    });
});

describe('pushStickSample', () => {
    it('keeps a resting sample and counts it', () => {
        const state = pushStickSample({ samples: [], restCount: 0 }, 0.02, 0, 0.15);
        expect(state.samples).toEqual([{ x: 0.02, y: 0 }]);
        expect(state.restCount).toBe(1);
    });

    it('keeps a sample well outside the deadzone and clears the rest count', () => {
        const resting = { samples: [{ x: 0, y: 0 }], restCount: 4 };
        const state = pushStickSample(resting, 0.9, 0, 0.15);
        expect(state.restCount).toBe(0);
        expect(state.samples).toEqual([
            { x: 0, y: 0 },
            { x: 0.9, y: 0 },
        ]);
    });

    // One cap for both sticks: the buffers used to be 600 on the left and 1200
    // on the right, so the two readouts summarised different windows, and the
    // left-hand `>= 1200` test inside a `< 1200` guard was unreachable.
    it('caps the buffer at MAX_STICK_SAMPLES and drops the oldest sample', () => {
        let state: { samples: readonly StickPoint[]; restCount: number } = {
            samples: [],
            restCount: 0,
        };
        for (let i = 0; i < MAX_STICK_SAMPLES + 25; i += 1) {
            state = pushStickSample(state, 0.9, 0, 0.15);
        }
        expect(state.samples).toHaveLength(MAX_STICK_SAMPLES);
        // The window slid: the newest sample is the last one pushed.
        expect(state.samples[state.samples.length - 1]).toEqual({ x: 0.9, y: 0 });
    });

    it('exposes one shared cap, not one per stick', () => {
        expect(MAX_STICK_SAMPLES).toBe(600);
    });
});

describe('detectStickDrift', () => {
    it('reports a centered noisy stick as not drifting', () => {
        const samples = [
            { x: 0.01, y: -0.01 },
            { x: -0.01, y: 0.01 },
            { x: 0.005, y: 0.005 },
        ];
        const result = detectStickDrift(samples, 0.15);
        expect(result.drifting).toBe(false);
        expect(result.meanOffset).toBeLessThan(0.02);
    });

    it('reports a biased stick as drifting', () => {
        const samples = [
            { x: 0.3, y: 0.0 },
            { x: 0.31, y: 0.01 },
            { x: 0.29, y: -0.01 },
        ];
        const result = detectStickDrift(samples, 0.15);
        expect(result.drifting).toBe(true);
        expect(result.meanOffset).toBeGreaterThan(0.25);
    });

    it('returns zeroed stats for an empty resting window', () => {
        expect(detectStickDrift([], 0.15)).toEqual({
            meanOffset: 0,
            maxOffset: 0,
            noise: 0,
            drifting: false,
        });
    });

    it('clamps out-of-range samples to the unit circle', () => {
        const result = detectStickDrift([{ x: 5, y: 5 }], 0.15);
        expect(result.maxOffset).toBeCloseTo(Math.SQRT2, 5);
    });
});

describe('drift formatting', () => {
    it('converts an offset to a percentage', () => {
        expect(driftPercent(0.12)).toBeCloseTo(12, 5);
    });

    it('maps percentages onto tones with 5% and 10% breaks', () => {
        expect(driftTone(0)).toBe('neutral');
        expect(driftTone(3)).toBe('success');
        expect(driftTone(5)).toBe('success');
        expect(driftTone(7)).toBe('warning');
        expect(driftTone(10)).toBe('warning');
        expect(driftTone(12)).toBe('danger');
    });
});

describe('circularityError', () => {
    it('is approximately zero for a full rotation', () => {
        const samples = Array.from({ length: 72 }, (_, i) => {
            const angle = (i / 72) * Math.PI * 2;
            return { x: Math.cos(angle), y: Math.sin(angle) };
        });
        const result = circularityError(samples);
        expect(result.error).toBeLessThan(0.02);
        expect(result.coverage).toBe(1);
        expect(result.coveredSectors).toBe(36);
        expect(result.radii).toHaveLength(36);
    });

    it('reports corner error for a squarish envelope', () => {
        const samples: { x: number; y: number }[] = [];
        for (let i = 0; i < 72; i += 1) {
            const angle = (i / 72) * Math.PI * 2;
            // Square of half-width 1: radius varies from 1 to sqrt(2).
            const r = 1 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
            samples.push({ x: Math.cos(angle) * r * 0.75, y: Math.sin(angle) * r * 0.75 });
        }
        const result = circularityError(samples);
        expect(result.error).toBeGreaterThan(0.05);
    });

    it('returns zero for an empty sample list', () => {
        const result = circularityError([]);
        expect(result.error).toBe(0);
        expect(result.coverage).toBe(0);
    });

    it('reports partial coverage for an incomplete rotation', () => {
        const samples = Array.from({ length: 9 }, (_, i) => {
            const angle = (i / 9) * Math.PI * 2;
            return { x: Math.cos(angle), y: Math.sin(angle) };
        });
        const result = circularityError(samples);
        expect(result.coverage).toBeLessThan(1);
        expect(result.coveredSectors).toBeLessThan(36);
    });
});

describe('rotation helpers', () => {
    it('builds a polygon with nulls for unsampled sectors', () => {
        const result = circularityError([{ x: 1, y: 0 }]);
        const polygon = rotationPolygon(result, sampledSectors([{ x: 1, y: 0 }]));
        expect(polygon).toHaveLength(36);
        expect(polygon.filter(Boolean)).toHaveLength(1);
    });

    it('sampledSectors marks exactly the sectors that were hit', () => {
        const seen = sampledSectors([
            { x: 1, y: 0 },
            { x: -1, y: 0 },
        ]);
        expect(seen.filter(Boolean)).toHaveLength(2);
    });
});

describe('button coverage', () => {
    it('initializes from the pad button count', () => {
        const covered = createCoverage(STANDARD_BUTTON_COUNT);
        expect(covered).toHaveLength(17);
        expect(buttonCoverage(covered).total).toBe(17);
    });

    it('marks valid buttons without growing the array', () => {
        const covered = createCoverage(4);
        const next = buttonCoverageReducer(covered, 2);
        expect(next).toEqual([false, false, true, false]);
        expect(buttonCoverageReducer(next, 9)).toBe(next);
        expect(buttonCoverageReducer(next, -1)).toBe(next);
    });

    it('summarizes tested buttons', () => {
        const summary = buttonCoverage([true, true, false, false]);
        expect(summary.testedCount).toBe(2);
        expect(summary.ratio).toBe(0.5);
    });

    it('summarizes an empty coverage array', () => {
        expect(buttonCoverage([]).ratio).toBe(0);
    });
});

describe('trigger range', () => {
    it('tracks min and max and detects the full range', () => {
        let state = createTriggerRange();
        state = triggerRangeReducer(state, 0.02);
        state = triggerRangeReducer(state, 0.98);
        expect(state.fullRange).toBe(true);
        expect(state.min).toBeCloseTo(0.02, 5);
        expect(state.max).toBeCloseTo(0.98, 5);
    });

    it('does not report full range for a partial range', () => {
        let state = createTriggerRange();
        state = triggerRangeReducer(state, 0.4);
        state = triggerRangeReducer(state, 0.6);
        expect(state.fullRange).toBe(false);
    });

    it('labels an untouched trigger with an em dash', () => {
        expect(triggerSpanLabel(createTriggerRange())).toBe('—');
    });

    it('labels a swept trigger as a percentage span', () => {
        let state = triggerRangeReducer(createTriggerRange(), 0);
        state = triggerRangeReducer(state, 1);
        expect(triggerSpanLabel(state)).toBe('0–100%');
    });

    it('reports the peak of an untouched trigger as null', () => {
        expect(triggerPeak(createTriggerRange())).toBeNull();
    });

    it('reports the highest value seen as a whole percentage', () => {
        let state = triggerRangeReducer(createTriggerRange(), 0.1);
        state = triggerRangeReducer(state, 0.62);
        expect(triggerPeak(state)).toBe(62);
    });
});

describe('circularity reach', () => {
    it('is null before any sector is sampled', () => {
        expect(circularityReach(circularityError([]))).toBeNull();
    });

    it('is the mean sampled radius as a percentage of the rim', () => {
        const result = circularityError([
            { x: 0.5, y: 0 },
            { x: 0, y: 0.5 },
            { x: -0.5, y: 0 },
            { x: 0, y: -0.5 },
        ]);
        expect(result.coveredSectors).toBeGreaterThan(0);
        expect(circularityReach(result)).toBe(50);
    });
});

describe('estimatePollingHz', () => {
    it('derives Hz from timestamp deltas', () => {
        const stamps = [0, 8, 16, 24, 32];
        expect(estimatePollingHz(stamps).hz).toBe(125);
    });

    it('needs at least two samples', () => {
        expect(estimatePollingHz([]).hz).toBe(0);
        expect(estimatePollingHz([5]).hz).toBe(0);
    });

    it('ignores repeated timestamps', () => {
        expect(estimatePollingHz([10, 10, 10]).hz).toBe(0);
    });

    it('rounds to one decimal', () => {
        const stamps = [0, 7, 14, 21];
        const result = estimatePollingHz(stamps);
        expect(result.hz).toBeCloseTo(142.9, 1);
    });
});

describe('evaluateVerdict', () => {
    const base = {
        hasPad: true,
        testedCount: 17,
        buttonTotal: 17,
        leftDriftPercent: 1,
        rightDriftPercent: 1,
        leftDriftKnown: true,
        rightDriftKnown: true,
        leftCircularity: 0.95,
        rightCircularity: 0.95,
        leftTrigger: { min: 0, max: 1, fullRange: true },
        rightTrigger: { min: 0, max: 1, fullRange: true },
    };

    it('offers a pass when everything is in spec', () => {
        expect(evaluateVerdict(base)).toEqual({
            kind: 'pass',
            reasonKey: 'tests.gamepad.verdict.pass',
            params: {},
        });
    });

    it('offers a fail when drift exceeds 10%', () => {
        const verdict = evaluateVerdict({ ...base, leftDriftPercent: 12 });
        expect(verdict?.kind).toBe('fail');
        expect(verdict?.reasonKey).toBe('tests.gamepad.verdict.drift');
        expect(verdict?.params).toEqual({ percent: 12 });
    });

    it('stays silent without a pad', () => {
        expect(evaluateVerdict({ ...base, hasPad: false })).toBeNull();
    });

    it('stays silent while evidence is incomplete', () => {
        expect(evaluateVerdict({ ...base, testedCount: 4 })).toBeNull();
        expect(evaluateVerdict({ ...base, leftCircularity: 0.2 })).toBeNull();
        expect(
            evaluateVerdict({
                ...base,
                rightTrigger: { min: 0.2, max: 0.5, fullRange: false },
            }),
        ).toBeNull();
    });

    it('never reports drift before the stick has been seen at rest', () => {
        // A stick that never rested has no drift evidence, so the reading is an
        // em dash and no verdict may be invented from the raw offset.
        expect(
            evaluateVerdict({ ...base, leftDriftPercent: 42, leftDriftKnown: false }),
        ).toEqual({
            kind: 'pass',
            reasonKey: 'tests.gamepad.verdict.pass',
            params: {},
        });
        expect(
            evaluateVerdict({
                ...base,
                leftDriftPercent: 42,
                leftDriftKnown: false,
                rightDriftPercent: 42,
                rightDriftKnown: false,
                leftCircularity: 0.2,
            }),
        ).toBeNull();
    });

    it('stays silent when drift is between 5% and 10% but everything else passed', () => {
        // Above the pass threshold (5%) but below the fail threshold (10%): ask the tester.
        expect(evaluateVerdict({ ...base, rightDriftPercent: 7 })).toBeNull();
    });

    it('exposes the deadzone presets as ascending fractions', () => {
        expect(DEADZONE_PRESETS).toEqual([0, 0.05, 0.1, 0.15]);
    });
});

describe('standard mapping face buttons', () => {
    it('maps button indices to the Xbox diamond: 0 A bottom, 1 B right, 2 X left, 3 Y top', () => {
        expect(FACE_BUTTONS.map(b => [b.index, b.label, b.position])).toEqual([
            [0, 'A', 'bottom'],
            [1, 'B', 'right'],
            [2, 'X', 'left'],
            [3, 'Y', 'top'],
        ]);
    });

    it('looks a face button up by position and by index', () => {
        expect(faceButtonAt('top')?.index).toBe(3);
        expect(faceButtonAt('bottom')?.label).toBe('A');
        expect(faceButtonByIndex(0)?.position).toBe('bottom');
        expect(faceButtonByIndex(2)?.label).toBe('X');
        expect(faceButtonByIndex(9)).toBeUndefined();
    });

    it('places each face button at its own centre with 40px between neighbours', () => {
        const top = FACE_CENTRES.top;
        const bottom = FACE_CENTRES.bottom;
        const left = FACE_CENTRES.left;
        const right = FACE_CENTRES.right;
        expect(bottom.cy - top.cy).toBe(80);
        expect(right.cx - left.cx).toBe(80);
        // A is below the middle, Y above it.
        expect(bottom.cy).toBeGreaterThan(FACE_CENTRES.right.cy);
        expect(top.cy).toBeLessThan(FACE_CENTRES.left.cy);
    });

    it('keeps the left stick above the D-pad and the face buttons above the right stick', () => {
        const { leftStick, dpad, rightStick, face } = CONTROLLER_LAYOUT;
        // Left stick upper-left, D-pad lower-left: 12px clearance at least.
        expect(leftStick.cy + leftStick.r + 12).toBeLessThanOrEqual(dpad.y);
        expect(leftStick.cx).toBeLessThan(dpad.x + dpad.size / 2);
        // Face buttons upper-right, right stick lower-right.
        expect(face.cy + face.r + 12).toBeLessThanOrEqual(rightStick.cy - rightStick.r);
        expect(face.cx).toBeGreaterThan(rightStick.cx);
    });

    it('keeps the sticks clear of the D-pad and of each other', () => {
        const { leftStick, dpad, rightStick } = CONTROLLER_LAYOUT;
        const dpadRight = dpad.x + dpad.size;
        expect(leftStick.cx + leftStick.r + 12).toBeLessThanOrEqual(dpadRight);
        expect(rightStick.cx - rightStick.r).toBeGreaterThanOrEqual(leftStick.cx + leftStick.r + 12);
        // D-pad ends above the bottom of the shell.
        expect(dpad.y + dpad.size).toBeLessThan(400);
    });

    it('keeps every pair of drawn elements 12px apart, trigger bars included', () => {
        // The face buttons are four circles, so the clearance set carries four
        // of them. The gap is the real geometric one: centre distance minus
        // radii for two circles, centre-to-box distance minus the radius for a
        // circle against a bar. An axis-aligned box gap would report -4 for two
        // diagonal buttons that are in fact 12.6px apart.
        type Shape =
            | { readonly kind: 'circle'; readonly cx: number; readonly cy: number; readonly r: number }
            | { readonly kind: 'rect'; readonly x: number; readonly y: number; readonly w: number; readonly h: number };
        const circle = (cx: number, cy: number, r: number): Shape => ({ kind: 'circle', cx, cy, r });
        const rect = (x: number, y: number, w: number, h: number): Shape => ({ kind: 'rect', x, y, w, h });
        const { leftStick, dpad, rightStick, face, leftBumper, rightBumper, leftTrigger, rightTrigger, stickR } =
            CONTROLLER_LAYOUT;
        const shapes: readonly Shape[] = [
            circle(leftStick.cx, leftStick.cy, leftStick.r),
            circle(rightStick.cx, rightStick.cy, rightStick.r),
            ...Object.values(FACE_CENTRES).map(centre => circle(centre.cx, centre.cy, face.r)),
            rect(dpad.x, dpad.y, dpad.size, dpad.size),
            rect(leftBumper.x, leftBumper.y, leftBumper.w, leftBumper.h),
            rect(rightBumper.x, rightBumper.y, rightBumper.w, rightBumper.h),
            rect(leftTrigger.x, leftTrigger.y, leftTrigger.w, leftTrigger.h),
            rect(rightTrigger.x, rightTrigger.y, rightTrigger.w, rightTrigger.h),
            circle(stickR.cx, stickR.cy, stickR.r),
        ];
        const gap = (a: Shape, b: Shape): number => {
            if (a.kind === 'circle' && b.kind === 'circle') {
                return Math.hypot(a.cx - b.cx, a.cy - b.cy) - a.r - b.r;
            }
            if (a.kind === 'circle' && b.kind === 'rect') {
                const dx = Math.max(b.x - a.cx, 0, a.cx - (b.x + b.w));
                const dy = Math.max(b.y - a.cy, 0, a.cy - (b.y + b.h));
                return Math.hypot(dx, dy) - a.r;
            }
            if (a.kind === 'rect' && b.kind === 'circle') return gap(b, a);
            if (a.kind === 'rect' && b.kind === 'rect') {
                return Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h));
            }
            return 0;
        };
        for (let i = 0; i < shapes.length; i += 1) {
            for (let j = i + 1; j < shapes.length; j += 1) {
                expect(gap(shapes[i]!, shapes[j]!), `shapes ${i} and ${j}`).toBeGreaterThanOrEqual(12);
            }
        }
    });

    it('centres View, Menu and Guide between the sticks', () => {
        const { view, menu, guide, leftStick, rightStick } = CONTROLLER_LAYOUT;
        expect(view.x).toBeGreaterThan(leftStick.cx);
        expect(menu.x + menu.w).toBeLessThan(rightStick.cx);
        expect(guide.cx).toBeGreaterThan(view.x);
        expect(guide.cx).toBeLessThan(menu.x + menu.w);
    });

    it('puts the bumpers above the face buttons and the triggers at the outer edges', () => {
        const { leftBumper, rightBumper, leftTrigger, rightTrigger, face } = CONTROLLER_LAYOUT;
        expect(leftBumper.y + leftBumper.h).toBeLessThan(face.cy - face.r);
        expect(rightBumper.y + rightBumper.h).toBeLessThan(face.cy - face.r);
        expect(leftTrigger.x + leftTrigger.w).toBeLessThan(leftBumper.x);
        expect(rightTrigger.x).toBeGreaterThan(rightBumper.x + rightBumper.w);
    });
});
