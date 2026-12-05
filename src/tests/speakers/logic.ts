// Framework-free logic for the speakers test module.
// No Vue imports, no src/core imports.

export const SWEEP_MIN_HZ = 20;
export const SWEEP_MAX_HZ = 20000;
export const A4_HZ = 440;
export const A4_MIDI = 69;
export const MAX_OUTPUT_GAIN = 0.25; // -12 dBFS ceiling for every gain path
export const DEFAULT_TONE_VOLUME = 0.1;
export const CLICK_FREE_ATTACK_S = 0.005;
export const SWEEP_REACTION_TIME_S = 0.25;

export type Channel = 'left' | 'right' | 'both';
export type SweepDirection = 'rising' | 'falling';
export type Polarity = 'inPhase' | 'inverted';
export type SinkIdSupport = 'audioContext' | 'mediaElement' | 'none';
export type RampKind = 'set' | 'linear' | 'setTargetAtTime';
export type Waveform = 'sine' | 'square' | 'triangle' | 'sawtooth';

/** Log-spaced frequency presets offered by the tone generator. */
export const TONE_PRESETS_HZ: readonly number[] = [60, 440, 1000, 10000];
export const TONE_MIN_HZ = 20;
export const TONE_MAX_HZ = 20000;

export interface GainPoint {
    time: number;
    value: number;
    ramp: RampKind;
    timeConstant?: number;
}

export interface AudibleRangeState {
    lowHz: number | null;
    highHz: number | null;
    complete: boolean;
}

export type AudibleRangeAction =
    | { type: 'markLow'; hz: number }
    | { type: 'markHigh'; hz: number }
    | { type: 'reset' }
    | { type: 'complete' };

export interface MarkedSweepOptions {
    pressTime: number;
    duration: number;
    direction?: SweepDirection;
    reactionTime?: number;
    min?: number;
    max?: number;
}

// ---------- Sweep (logarithmic 20 Hz .. 20 kHz) ----------

export function sweepFrequencyAtTime(
    t: number,
    duration: number,
    min: number = SWEEP_MIN_HZ,
    max: number = SWEEP_MAX_HZ
): number {
    const ratio = Math.pow(max / min, t / duration);
    return min * ratio;
}

export function fallingSweepFrequencyAtTime(
    t: number,
    duration: number,
    min: number = SWEEP_MIN_HZ,
    max: number = SWEEP_MAX_HZ
): number {
    const ratio = Math.pow(min / max, t / duration);
    return max * ratio;
}

export function sweepTimeAtFrequency(
    hz: number,
    duration: number,
    min: number = SWEEP_MIN_HZ,
    max: number = SWEEP_MAX_HZ
): number {
    const span = Math.log(max / min);
    const pos = Math.log(hz / min) / span;
    return pos * duration;
}

export function compensatedSweepTime(
    pressTime: number,
    reactionTime: number,
    duration: number
): number {
    const t = pressTime - reactionTime;
    if (t < 0) return 0;
    if (t > duration) return duration;
    return t;
}

export function markedSweepFrequency(options: MarkedSweepOptions): number {
    const min = options.min ?? SWEEP_MIN_HZ;
    const max = options.max ?? SWEEP_MAX_HZ;
    const reactionTime = options.reactionTime ?? SWEEP_REACTION_TIME_S;
    const direction = options.direction ?? 'rising';
    const t = compensatedSweepTime(options.pressTime, reactionTime, options.duration);
    return direction === 'falling'
        ? fallingSweepFrequencyAtTime(t, options.duration, min, max)
        : sweepFrequencyAtTime(t, options.duration, min, max);
}

// ---------- Note to frequency ----------

export function midiNoteToFrequency(midi: number): number {
    return A4_HZ * Math.pow(2, (midi - A4_MIDI) / 12);
}

// ---------- Channel scales (U5) ----------

/** U5: each channel plays a short scale rather than one tone, so a dead channel
 *  is obvious by ear. Left is do re mi fa (C4 D4 E4 F4); right is so la si do
 *  (G4 A4 B4 C5); both plays the full scale on both channels. */
export const SCALE_LEFT_MIDI: readonly number[] = [60, 62, 64, 65];
export const SCALE_RIGHT_MIDI: readonly number[] = [67, 69, 71, 72];

/** Seconds per note: long enough to hear the pitch, short enough that the whole
 *  scale finishes in about 1.3 s (2.6 s for the full scale on both). */
export const NOTE_DURATION_S = 0.32;
/** Short attack/release so a note never clicks at either end. */
export const NOTE_ATTACK_S = 0.01;
export const NOTE_RELEASE_S = 0.05;

/** The MIDI notes a channel plays, in order. */
export function scaleForChannel(channel: Channel): number[] {
    if (channel === 'left') return [...SCALE_LEFT_MIDI];
    if (channel === 'right') return [...SCALE_RIGHT_MIDI];
    return [...SCALE_LEFT_MIDI, ...SCALE_RIGHT_MIDI];
}

/** The same scale as frequencies, in Hz, in play order. */
export function scaleFrequenciesForChannel(channel: Channel): number[] {
    return scaleForChannel(channel).map(midiNoteToFrequency);
}

/** Envelope for one note: attack, hold, release, all inside the output ceiling. */
export function noteEnvelope(
    startTime: number,
    peak: number,
    duration: number = NOTE_DURATION_S
): GainPoint[] {
    const hold = Math.max(0, duration - NOTE_ATTACK_S - NOTE_RELEASE_S);
    return gainRampEnvelope(startTime, peak, NOTE_ATTACK_S, hold, NOTE_RELEASE_S);
}

/** Absolute start time of note `index` in a scale that begins at `startTime`. */
export function noteStartTime(startTime: number, index: number): number {
    return startTime + index * NOTE_DURATION_S;
}

// ---------- Channel / panner ----------

export function panForChannel(channel: Channel): number {
    if (channel === 'left') return -1;
    if (channel === 'right') return 1;
    return 0;
}

// ---------- Gain ----------

export function voiceGain(volume: number, voiceCount: number): number {
    const v = volume > MAX_OUTPUT_GAIN ? MAX_OUTPUT_GAIN : volume;
    return v / voiceCount;
}

export function gainRampEnvelope(
    startTime: number,
    peak: number,
    attack: number,
    hold: number,
    release: number
): GainPoint[] {
    const clampedPeak = peak > MAX_OUTPUT_GAIN ? MAX_OUTPUT_GAIN : peak;
    const t0 = startTime;
    const t1 = t0 + attack;
    const t2 = t1 + hold;
    const t3 = t2 + release;
    const timeConstant = release / 5;
    return [
        { time: t0, value: 0, ramp: 'set' },
        { time: t1, value: clampedPeak, ramp: 'linear' },
        { time: t2, value: 0, ramp: 'setTargetAtTime', timeConstant },
        { time: t3, value: 0, ramp: 'set' },
    ];
}

// ---------- Chord ----------

export const MAJOR_CHORD_INTERVALS: readonly number[] = [0, 4, 7];

export function chordFrequencies(rootHz: number, intervals: readonly number[]): number[] {
    const out: number[] = [];
    for (const semi of intervals) {
        out.push(rootHz * Math.pow(2, semi / 12));
    }
    return out;
}

export function pleasantChordFrequencies(rootHz: number = midiNoteToFrequency(60)): number[] {
    return chordFrequencies(rootHz, MAJOR_CHORD_INTERVALS);
}

// ---------- Polarity / phase ----------

export function rightChannelPolarityMultiplier(polarity: Polarity): number {
    return polarity === 'inverted' ? -1 : 1;
}

// ---------- Audible range reducer ----------

export function createAudibleRange(): AudibleRangeState {
    return { lowHz: null, highHz: null, complete: false };
}

export function audibleRangeReducer(
    state: AudibleRangeState,
    action: AudibleRangeAction
): AudibleRangeState {
    switch (action.type) {
        case 'markLow': {
            return { ...state, lowHz: action.hz };
        }
        case 'markHigh': {
            return { ...state, highHz: action.hz };
        }
        case 'reset':
            return createAudibleRange();
        case 'complete':
            return { ...state, complete: true };
        default: {
            const _exhaustive: never = action;
            throw new Error(`Unhandled action: ${String(_exhaustive)}`);
        }
    }
}

export function audibleRangeSpanOctaves(lowHz: number, highHz: number): number {
    if (highHz <= lowHz) return 0;
    return Math.log2(highHz / lowHz);
}

export function isAudibleRangeComplete(state: AudibleRangeState): boolean {
    return state.lowHz !== null && state.highHz !== null && state.lowHz < state.highHz;
}

// ---------- SinkId feature detection ----------

export function detectSinkIdSupport(
    audioContextHasSetSinkId: boolean,
    mediaElementHasSetSinkId: boolean
): SinkIdSupport {
    if (audioContextHasSetSinkId) return 'audioContext';
    if (mediaElementHasSetSinkId) return 'mediaElement';
    return 'none';
}

// ---------- Tone generator helpers ----------

export function clampFrequency(hz: number): number {
    if (!Number.isFinite(hz)) return A4_HZ;
    if (hz < TONE_MIN_HZ) return TONE_MIN_HZ;
    if (hz > TONE_MAX_HZ) return TONE_MAX_HZ;
    return hz;
}

/** Slider position (0..1) for a frequency on a log axis. */
export function logPosition(hz: number): number {
    const clamped = clampFrequency(hz);
    return Math.log(clamped / TONE_MIN_HZ) / Math.log(TONE_MAX_HZ / TONE_MIN_HZ);
}

/** Frequency for a log slider position (0..1). */
export function frequencyAtLogPosition(pos: number): number {
    const clamped = pos < 0 ? 0 : pos > 1 ? 1 : pos;
    return clampFrequency(TONE_MIN_HZ * Math.pow(TONE_MAX_HZ / TONE_MIN_HZ, clamped));
}

// ---------- Output level meter ----------

/** dBFS for a linear amplitude, floored at -60 and clamped to 0. */
export function amplitudeToDb(amplitude: number): number {
    if (!Number.isFinite(amplitude) || amplitude <= 0) return -60;
    const db = 20 * Math.log10(amplitude);
    if (db < -60) return -60;
    if (db > 0) return 0;
    return db;
}

/** Map dBFS (-60..0) to a 0..100 meter percentage. */
export function dbToPercent(db: number): number {
    if (!Number.isFinite(db)) return 0;
    const clamped = db < -60 ? -60 : db > 0 ? 0 : db;
    return ((clamped + 60) / 60) * 100;
}

/** Nearest preset to a frequency, or null when none is close. */
export function nearestPreset(hz: number): number | null {
    let best: number | null = null;
    let bestDist = Infinity;
    for (const p of TONE_PRESETS_HZ) {
        const d = Math.abs(Math.log(p / hz));
        if (d < bestDist) {
            bestDist = d;
            best = p;
        }
    }
    return best;
}

// ---------- Formatting ----------

export function formatHz(hz: number | null | undefined): string {
    if (hz === null || hz === undefined || !Number.isFinite(hz)) return '—';
    if (hz >= 1000) return `${(hz / 1000).toFixed(hz >= 10000 ? 0 : 1)} kHz`;
    return `${Math.round(hz)} Hz`;
}

export function formatDb(db: number | null | undefined): string {
    if (db === null || db === undefined || !Number.isFinite(db)) return '—';
    return `${db.toFixed(1)} dBFS`;
}