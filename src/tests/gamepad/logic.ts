// Framework-free logic for the gamepad test module.
// No Vue imports, no src/core imports.

export interface StickPoint {
    readonly x: number;
    readonly y: number;
}

export interface StickDriftResult {
    readonly meanOffset: number;
    readonly maxOffset: number;
    readonly noise: number;
    readonly drifting: boolean;
}

export interface CircularityResult {
    readonly error: number;
    readonly coverage: number;
    readonly coveredSectors: number;
    readonly totalSectors: number;
    readonly radii: readonly number[];
}

export interface AxisChange {
    readonly index: number;
    readonly previous: number;
    readonly next: number;
    readonly delta: number;
}

export interface ButtonCoverageSummary {
    readonly tested: readonly boolean[];
    readonly testedCount: number;
    readonly total: number;
    readonly ratio: number;
}

export interface TriggerRange {
    readonly min: number;
    readonly max: number;
    readonly fullRange: boolean;
}

/** Standard-mapping button count (Xbox-style layout). */
export const STANDARD_BUTTON_COUNT = 17;

/** Sectors used for the recorded rotation path and circularity error. */
export const CIRCULARITY_SECTORS = 36;

/** Deadzone presets offered by the segmented control, as fractions. */
export const DEADZONE_PRESETS = [0, 0.05, 0.1, 0.15] as const;

/**
 * Cap on the stick samples kept per stick. The buffers are bounded so a pad
 * streaming at 1000 Hz cannot grow them forever; both sticks use this one cap
 * so the left and right readouts are computed from the same window.
 */
export const MAX_STICK_SAMPLES = 600;

/** Where a standard-mapping face button sits on the drawn controller. */
export type FacePosition = 'top' | 'right' | 'bottom' | 'left';

export interface FaceButton {
    /** Gamepad button index. */
    readonly index: number;
    /** Letter printed on the cap. */
    readonly label: string;
    /** Position on the Xbox-style diamond. */
    readonly position: FacePosition;
}

/**
 * Standard mapping, Xbox-style diamond: 0 = A bottom, 1 = B right,
 * 2 = X left, 3 = Y top. The drawn positions and the printed letters both
 * come from this table so they can never disagree again.
 */
export const FACE_BUTTONS: readonly FaceButton[] = [
    { index: 0, label: 'A', position: 'bottom' },
    { index: 1, label: 'B', position: 'right' },
    { index: 2, label: 'X', position: 'left' },
    { index: 3, label: 'Y', position: 'top' },
];

/** The face button sitting at a position, if any. */
export function faceButtonAt(position: FacePosition): FaceButton | undefined {
    return FACE_BUTTONS.find(button => button.position === position);
}

/** The face button with a gamepad index, if it is one of the four. */
export function faceButtonByIndex(index: number): FaceButton | undefined {
    return FACE_BUTTONS.find(button => button.index === index);
}

/** Centre of a face-button position inside the 640x400 viewBox. */
export interface FaceCentre {
    readonly cx: number;
    readonly cy: number;
}

export const FACE_CENTRES: Readonly<Record<FacePosition, FaceCentre>> = {
    top: { cx: 470, cy: 104 },
    right: { cx: 510, cy: 144 },
    bottom: { cx: 470, cy: 184 },
    left: { cx: 430, cy: 144 },
};

/**
 * Xbox arrangement inside the 640x400 viewBox. Every group is a box the
 * renderer can check clearance against, so nothing overlaps.
 */
export const CONTROLLER_LAYOUT = {
    leftStick: { cx: 196, cy: 124, r: 44 },
    dpad: { x: 152, y: 220, size: 116 },
    rightStick: { cx: 404, cy: 272, r: 44 },
    face: { cx: 470, cy: 144, r: 22 },
    view: { x: 286, y: 126, w: 24, h: 16 },
    menu: { x: 330, y: 126, w: 24, h: 16 },
    guide: { cx: 320, cy: 168, r: 13 },
    /* Right stick click (button 17): inside the shell, 13px clear of the
       well (404+44=448 ends the well; 520-13=507 starts the click). The
       shell's bottom-right edge runs from (448,236) to (474,288), so at
       cy 272 the body starts at x 478: 474 was ON that edge (10 of 16
       probe points inside), 520 leaves 20px of margin past the 8px ring. */
    stickR: { cx: 520, cy: 272, r: 13 },
    leftBumper: { x: 150, y: 40, w: 120, h: 18 },
    rightBumper: { x: 370, y: 40, w: 120, h: 18 },
    /* Analog triggers are bars above the face cluster. The face cluster sits
       at x 430..510, so the right bar (508..548) clears every button by 16px
       in x and 34px in y; the left bar mirrors it over the left shoulder. */
    leftTrigger: { x: 92, y: 70, w: 40, h: 18 },
    rightTrigger: { x: 508, y: 70, w: 40, h: 18 },
} as const;

export type DriftTone = 'neutral' | 'success' | 'warning' | 'danger';

function clampUnit(value: number): number {
    if (!Number.isFinite(value)) return 0;
    if (value < -1) return -1;
    if (value > 1) return 1;
    return value;
}

function finite(value: number, fallback = 0): number {
    return Number.isFinite(value) ? value : fallback;
}

export function applyDeadzone(value: number, deadzone = 0): number {
    if (Math.abs(value) <= deadzone) {
        return 0;
    }

    return value;
}

export function stickOffset(x: number, y: number): number {
    return Math.hypot(finite(x), finite(y));
}

/** What one poll of a stick contributes to the sample window. */
export interface StickSampleState {
    /** Samples kept for this stick, oldest first, capped at MAX_STICK_SAMPLES. */
    readonly samples: readonly StickPoint[];
    /** Consecutive polls at rest, i.e. inside the deadzone. */
    restCount: number;
}

/**
 * Fold one polled stick position into the sample window.
 *
 * A sample is kept when the stick is at rest (offset inside the deadzone) or
 * clearly away from it (offset past twice the deadzone, so the user is not
 * holding it). Both buffers share MAX_STICK_SAMPLES, so the left and right
 * readouts summarise the same window.
 */
export function pushStickSample(
    state: StickSampleState,
    x: number,
    y: number,
    deadzone = 0.15,
): StickSampleState {
    const offset = stickOffset(x, y);
    const point = { x, y };
    let samples = state.samples;
    let restCount = state.restCount;

    if (offset <= deadzone) {
        restCount += 1;
        samples = appendSample(samples, point);
    } else {
        if (restCount > 0 && offset > deadzone * 2) restCount = 0;
        if (offset > deadzone) samples = appendSample(samples, point);
    }

    return { samples, restCount };
}

function appendSample(samples: readonly StickPoint[], point: StickPoint): StickPoint[] {
    const kept = samples.length >= MAX_STICK_SAMPLES ? samples.slice(1) : samples;
    return [...kept, point];
}

export function detectStickDrift(
    samples: readonly StickPoint[],
    deadzone = 0.15
): StickDriftResult {
    if (samples.length === 0) {
        return {
            meanOffset: 0,
            maxOffset: 0,
            noise: 0,
            drifting: false,
        };
    }

    const clamped = samples.map(sample => ({
        x: clampUnit(sample.x),
        y: clampUnit(sample.y),
    }));
    const meanX = clamped.reduce((sum, point) => sum + point.x, 0) / clamped.length;
    const meanY = clamped.reduce((sum, point) => sum + point.y, 0) / clamped.length;
    const meanOffset = Math.hypot(meanX, meanY);
    const maxOffset = clamped.reduce(
        (max, point) => Math.max(max, Math.hypot(point.x, point.y)),
        0
    );
    const noise = Math.sqrt(
        clamped.reduce((sum, point) => {
            const differenceX = point.x - meanX;
            const differenceY = point.y - meanY;
            return sum + differenceX * differenceX + differenceY * differenceY;
        }, 0) / clamped.length
    );

    return {
        meanOffset,
        maxOffset,
        noise,
        drifting: meanOffset > deadzone,
    };
}

/** Drift as a percentage of full stick travel (1.0 = 100%). */
export function driftPercent(meanOffset: number): number {
    return finite(meanOffset) * 100;
}

export function driftTone(percent: number): DriftTone {
    if (!Number.isFinite(percent) || percent <= 0) return 'neutral';
    if (percent > 10) return 'danger';
    if (percent > 5) return 'warning';
    return 'success';
}

export function circularityError(
    samples: readonly StickPoint[],
    sectors = CIRCULARITY_SECTORS
): CircularityResult {
    const totalSectors = Math.max(1, Math.trunc(sectors));
    const hasSample = new Array<boolean>(totalSectors).fill(false);
    const maxRadius = new Array<number>(totalSectors).fill(0);
    let coveredSectors = 0;

    for (const sample of samples) {
        const x = clampUnit(sample.x);
        const y = clampUnit(sample.y);
        const radius = Math.hypot(x, y);
        const angle = Math.atan2(y, x);
        const sector = Math.min(
            totalSectors - 1,
            Math.max(0, Math.floor(((angle + Math.PI) / (Math.PI * 2)) * totalSectors))
        );

        if (!hasSample[sector]) {
            hasSample[sector] = true;
            coveredSectors += 1;
        }

        const currentMax = maxRadius[sector] as number;
        if (radius > currentMax) {
            maxRadius[sector] = radius;
        }
    }

    let totalError = 0;

    for (let sector = 0; sector < totalSectors; sector += 1) {
        if (hasSample[sector]) {
            totalError += Math.abs((maxRadius[sector] as number) - 1);
        }
    }

    const error = coveredSectors === 0 ? 0 : totalError / coveredSectors;
    const coverage = coveredSectors / totalSectors;

    return {
        error,
        coverage,
        coveredSectors,
        totalSectors,
        radii: maxRadius,
    };
}

/** Outer polygon of the recorded rotation, one point per sector (null when unsampled). */
export function rotationPolygon(
    result: CircularityResult,
    hasSample: readonly boolean[]
): ReadonlyArray<StickPoint | null> {
    return result.radii.map((radius, index) =>
        hasSample[index] ? { x: radius, y: radius } : null
    );
}

/** Which sectors of the rotation have been sampled at least once. */
export function sampledSectors(
    samples: readonly StickPoint[],
    sectors = CIRCULARITY_SECTORS
): boolean[] {
    const totalSectors = Math.max(1, Math.trunc(sectors));
    const seen = new Array<boolean>(totalSectors).fill(false);
    for (const sample of samples) {
        const x = clampUnit(sample.x);
        const y = clampUnit(sample.y);
        const angle = Math.atan2(y, x);
        const sector = Math.min(
            totalSectors - 1,
            Math.max(0, Math.floor(((angle + Math.PI) / (Math.PI * 2)) * totalSectors))
        );
        seen[sector] = true;
    }
    return seen;
}

export function createCoverage(count: number): boolean[] {
    const size = Math.max(0, Math.trunc(count));
    return new Array<boolean>(size).fill(false);
}

export function buttonCoverageReducer(
    covered: readonly boolean[],
    buttonIndex: number
): readonly boolean[] {
    if (buttonIndex < 0 || buttonIndex >= covered.length || covered[buttonIndex]) {
        return covered;
    }

    const next = covered.slice();
    next[buttonIndex] = true;
    return next;
}

export function buttonCoverage(covered: readonly boolean[]): ButtonCoverageSummary {
    const testedCount = covered.filter(value => value).length;

    return {
        tested: covered.slice(),
        testedCount,
        total: covered.length,
        ratio: covered.length === 0 ? 0 : testedCount / covered.length,
    };
}

export function createTriggerRange(): TriggerRange {
    return {
        min: 1,
        max: 0,
        fullRange: false,
    };
}

export function triggerRangeReducer(
    state: TriggerRange,
    value: number,
    tolerance = 0.05
): TriggerRange {
    const safe = finite(value, 0);
    const min = Math.min(state.min, safe);
    const max = Math.max(state.max, safe);
    const fullRange = min <= tolerance && max >= 1 - tolerance;

    return {
        min,
        max,
        fullRange,
    };
}

/** Human label for a trigger's reached span, e.g. "0–100%". */
export function triggerSpanLabel(state: TriggerRange): string {
    if (state.max === 0 && state.min === 1) return '—';
    return `${Math.round(state.min * 100)}–${Math.round(state.max * 100)}%`;
}

/** Highest value the trigger has reported, as a whole percentage. */
export function triggerPeak(state: TriggerRange): number | null {
    if (state.max === 0 && state.min === 1) return null;
    return Math.round(state.max * 100);
}

/** Mean reach of the recorded rotation as a percentage of the rim, or null
 *  when no sector has been sampled yet. */
export function circularityReach(result: CircularityResult): number | null {
    if (result.coveredSectors === 0) return null;
    const radii = result.radii.filter(radius => radius > 0);
    if (radii.length === 0) return null;
    const mean = radii.reduce((sum, radius) => sum + radius, 0) / radii.length;
    return Math.round(mean * 100);
}

export function diffAxisSnapshots(
    previous: readonly number[],
    next: readonly number[],
    epsilon = 0
): readonly AxisChange[] {
    const length = Math.max(previous.length, next.length);
    const changes: AxisChange[] = [];

    for (let index = 0; index < length; index += 1) {
        const previousValue = previous[index] ?? 0;
        const nextValue = next[index] ?? 0;
        const delta = nextValue - previousValue;

        if (Math.abs(delta) > epsilon) {
            changes.push({
                index,
                previous: previousValue,
                next: nextValue,
                delta,
            });
        }
    }

    return changes;
}

export interface PollingEstimate {
    readonly hz: number;
    readonly samples: number;
}

/**
 * Estimate the pad's report rate from `Gamepad.timestamp` changes.
 * `timestamps` are the raw millisecond values observed in arrival order.
 */
export function estimatePollingHz(timestamps: readonly number[]): PollingEstimate {
    const clean = timestamps.filter(value => Number.isFinite(value) && value >= 0);
    if (clean.length < 2) return { hz: 0, samples: clean.length };

    const deltas: number[] = [];
    for (let i = 1; i < clean.length; i += 1) {
        const delta = clean[i]! - clean[i - 1]!;
        if (delta > 0) deltas.push(delta);
    }
    if (deltas.length === 0) return { hz: 0, samples: clean.length };

    const mean = deltas.reduce((sum, d) => sum + d, 0) / deltas.length;
    if (mean <= 0) return { hz: 0, samples: clean.length };

    const hz = 1000 / mean;
    if (!Number.isFinite(hz) || hz > 1000) return { hz: 0, samples: clean.length };
    return { hz: Math.round(hz * 10) / 10, samples: clean.length };
}

export interface VerdictInput {
    readonly hasPad: boolean;
    readonly testedCount: number;
    readonly buttonTotal: number;
    readonly leftDriftPercent: number;
    readonly rightDriftPercent: number;
    /** False until the stick has been seen at rest, so drift is not invented. */
    readonly leftDriftKnown: boolean;
    readonly rightDriftKnown: boolean;
    readonly leftCircularity: number;
    readonly rightCircularity: number;
    readonly leftTrigger: TriggerRange;
    readonly rightTrigger: TriggerRange;
}

export type VerdictKind = 'pass' | 'fail';

export interface Verdict {
    readonly kind: VerdictKind;
    readonly reasonKey: string;
    readonly params: Record<string, string | number>;
}

/**
 * Decide which suggestion the dock should offer. Never concludes the test by itself:
 * the verdict is only a one-click proposal the tester can accept.
 */
export function evaluateVerdict(input: VerdictInput): Verdict | null {
    if (!input.hasPad) return null;

    const drift = Math.max(
        input.leftDriftKnown ? input.leftDriftPercent : 0,
        input.rightDriftKnown ? input.rightDriftPercent : 0,
    );
    if (drift > 10) {
        return {
            kind: 'fail',
            reasonKey: 'tests.gamepad.verdict.drift',
            params: { percent: Math.round(drift) },
        };
    }

    const buttonsDone = input.buttonTotal > 0 && input.testedCount >= input.buttonTotal;
    const sticksDone =
        input.leftCircularity >= 0.9 &&
        input.rightCircularity >= 0.9 &&
        input.leftCircularity > 0 &&
        input.rightCircularity > 0;
    const triggersDone = input.leftTrigger.fullRange && input.rightTrigger.fullRange;

    const driftKnown = input.leftDriftKnown || input.rightDriftKnown;
    if (buttonsDone && sticksDone && triggersDone && driftKnown && drift < 5) {
        return {
            kind: 'pass',
            reasonKey: 'tests.gamepad.verdict.pass',
            params: {},
        };
    }

    return null;
}