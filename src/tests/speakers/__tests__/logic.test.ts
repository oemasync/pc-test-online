import { describe, it, expect } from 'vitest';
import {
    SWEEP_MIN_HZ,
    SWEEP_MAX_HZ,
    MAX_OUTPUT_GAIN,
    SWEEP_REACTION_TIME_S,
    NOTE_DURATION_S,
    NOTE_ATTACK_S,
    NOTE_RELEASE_S,
    SCALE_LEFT_MIDI,
    SCALE_RIGHT_MIDI,
    sweepFrequencyAtTime,
    fallingSweepFrequencyAtTime,
    sweepTimeAtFrequency,
    compensatedSweepTime,
    markedSweepFrequency,
    midiNoteToFrequency,
    scaleForChannel,
    scaleFrequenciesForChannel,
    noteEnvelope,
    noteStartTime,
    panForChannel,
    gainRampEnvelope,
    voiceGain,
    chordFrequencies,
    pleasantChordFrequencies,
    MAJOR_CHORD_INTERVALS,
    rightChannelPolarityMultiplier,
    createAudibleRange,
    audibleRangeReducer,
    audibleRangeSpanOctaves,
    isAudibleRangeComplete,
    detectSinkIdSupport,
    type AudibleRangeState,
} from '../logic';

describe('sweep', () => {
    it('starts at min and ends at max', () => {
        expect(sweepFrequencyAtTime(0, 10)).toBeCloseTo(SWEEP_MIN_HZ, 6);
        expect(sweepFrequencyAtTime(10, 10)).toBeCloseTo(SWEEP_MAX_HZ, 6);
    });

    it('is logarithmic midpoint = geometric mean', () => {
        const mid = sweepFrequencyAtTime(5, 10);
        const geo = Math.sqrt(SWEEP_MIN_HZ * SWEEP_MAX_HZ);
        expect(mid).toBeCloseTo(geo, 3);
    });

    it('inverse round-trips', () => {
        for (const t of [0, 1, 2.5, 5, 9.9]) {
            const f = sweepFrequencyAtTime(t, 10);
            const t2 = sweepTimeAtFrequency(f, 10);
            expect(t2).toBeCloseTo(t, 6);
        }
    });

    it('falling sweep starts high ends low', () => {
        expect(fallingSweepFrequencyAtTime(0, 10)).toBeCloseTo(SWEEP_MAX_HZ, 6);
        expect(fallingSweepFrequencyAtTime(10, 10)).toBeCloseTo(SWEEP_MIN_HZ, 6);
    });

    it('reaction-time compensation lowers marked frequency on rising sweep', () => {
        const pressTime = 5;
        const marked = markedSweepFrequency({
            pressTime,
            duration: 10,
            reactionTime: SWEEP_REACTION_TIME_S,
        });
        const atPress = sweepFrequencyAtTime(pressTime, 10);
        expect(marked).toBeLessThan(atPress);
    });

    it('compensatedSweepTime clamps', () => {
        expect(compensatedSweepTime(0.1, 0.25, 10)).toBe(0);
        expect(compensatedSweepTime(20, 0.25, 10)).toBe(10);
    });
});

describe('note to frequency', () => {
    it('A4 = 440', () => {
        expect(midiNoteToFrequency(69)).toBeCloseTo(440, 6);
    });

    it('C4 ~ 261.63', () => {
        expect(midiNoteToFrequency(60)).toBeCloseTo(261.63, 2);
    });
});

describe('channels', () => {
    it('pan values', () => {
        expect(panForChannel('left')).toBe(-1);
        expect(panForChannel('right')).toBe(1);
        expect(panForChannel('both')).toBe(0);
    });
});

describe('gain ramp', () => {
    it('produces attack/hold/release envelope', () => {
        const pts = gainRampEnvelope(0, 0.3, 0.05, 0.3, 0.05);
        expect(pts).toHaveLength(4);
        expect(pts[0]?.value).toBe(0);
        expect(pts[0]?.ramp).toBe('set');
        expect(pts[1]?.value).toBeCloseTo(MAX_OUTPUT_GAIN, 6); // clamped to ceiling
        expect(pts[1]?.ramp).toBe('linear');
        expect(pts[2]?.ramp).toBe('setTargetAtTime');
        expect(pts[2]?.timeConstant).toBeCloseTo(0.05 / 5, 6); // release/5
        expect(pts[3]?.value).toBe(0);
        expect(pts[3]?.ramp).toBe('set');
        expect(pts[1]?.time).toBeCloseTo(0.05, 6);
        expect(pts[2]?.time).toBeCloseTo(0.35, 6);
        expect(pts[3]?.time).toBeCloseTo(0.4, 6);
    });

    it('caps peak at ceiling', () => {
        const pts = gainRampEnvelope(0, 10, 0.01, 0.1, 0.01);
        for (const p of pts) expect(p.value).toBeLessThanOrEqual(MAX_OUTPUT_GAIN);
    });

    it('no exponential ramp targets zero', () => {
        const pts = gainRampEnvelope(0, 0.2, 0.01, 0.1, 0.01);
        for (const p of pts) {
            if (p.value === 0) expect(p.ramp).not.toBe('linear');
        }
    });

    it('voiceGain keeps summed peak within ceiling', () => {
        const per = voiceGain(MAX_OUTPUT_GAIN, 3);
        expect(per * 3).toBeLessThanOrEqual(MAX_OUTPUT_GAIN + 1e-12);
    });
});

describe('chord', () => {
    it('major chord intervals', () => {
        const f = chordFrequencies(261.63, MAJOR_CHORD_INTERVALS);
        expect(f).toHaveLength(3);
        expect(f[0]).toBeCloseTo(261.63, 2);
        expect(f[1]).toBeCloseTo(329.63, 2);
        expect(f[2]).toBeCloseTo(392.0, 2);
    });

    it('pleasant chord defaults to C4 major', () => {
        const f = pleasantChordFrequencies();
        expect(f).toHaveLength(3);
    });
});

describe('polarity', () => {
    it('in-phase right multiplier +1', () => {
        expect(rightChannelPolarityMultiplier('inPhase')).toBe(1);
    });

    it('inverted right multiplier -1', () => {
        expect(rightChannelPolarityMultiplier('inverted')).toBe(-1);
    });
});

describe('audible range reducer', () => {
    it('starts empty', () => {
        const s = createAudibleRange();
        expect(s.lowHz).toBeNull();
        expect(s.highHz).toBeNull();
        expect(s.complete).toBe(false);
    });

    it('marks low/high', () => {
        let s: AudibleRangeState = createAudibleRange();
        s = audibleRangeReducer(s, { type: 'markLow', hz: 30 });
        s = audibleRangeReducer(s, { type: 'markHigh', hz: 18000 });
        expect(s.lowHz).toBe(30);
        expect(s.highHz).toBe(18000);
    });

    it('reset clears', () => {
        let s: AudibleRangeState = createAudibleRange();
        s = audibleRangeReducer(s, { type: 'markLow', hz: 30 });
        s = audibleRangeReducer(s, { type: 'reset' });
        expect(s.lowHz).toBeNull();
    });

    it('complete sets flag', () => {
        let s: AudibleRangeState = createAudibleRange();
        s = audibleRangeReducer(s, { type: 'complete' });
        expect(s.complete).toBe(true);
    });

    it('span octaves', () => {
        expect(audibleRangeSpanOctaves(100, 400)).toBeCloseTo(2, 6);
        expect(audibleRangeSpanOctaves(100, 100)).toBe(0);
    });

    it('isAudibleRangeComplete requires low<high', () => {
        let s: AudibleRangeState = createAudibleRange();
        s = audibleRangeReducer(s, { type: 'markLow', hz: 100 });
        s = audibleRangeReducer(s, { type: 'markHigh', hz: 50 });
        expect(isAudibleRangeComplete(s)).toBe(false);
        s = audibleRangeReducer(s, { type: 'markHigh', hz: 5000 });
        expect(isAudibleRangeComplete(s)).toBe(true);
    });
});

describe('sink id support', () => {
    it('detects via booleans', () => {
        expect(detectSinkIdSupport(true, false)).toBe('audioContext');
        expect(detectSinkIdSupport(false, true)).toBe('mediaElement');
        expect(detectSinkIdSupport(false, false)).toBe('none');
        expect(detectSinkIdSupport(true, true)).toBe('audioContext');
    });
});

// ---------------------------------------------------------------------------
// U5 — per-channel scales: left do re mi fa, right so la si do, both the full
// scale on both channels, ~300-350 ms per note with short envelopes.
// ---------------------------------------------------------------------------

describe('speakers U5 channel scales', () => {
    it('the two scales are the briefed notes, an octave apart', () => {
        expect(SCALE_LEFT_MIDI).toEqual([60, 62, 64, 65]); // C4 D4 E4 F4
        expect(SCALE_RIGHT_MIDI).toEqual([67, 69, 71, 72]); // G4 A4 B4 C5
    });

    it('left plays do re mi fa and right plays so la si do', () => {
        expect(scaleForChannel('left')).toEqual([60, 62, 64, 65]);
        expect(scaleForChannel('right')).toEqual([67, 69, 71, 72]);
    });

    it('both plays the full scale on both channels', () => {
        const both = scaleForChannel('both');
        expect(both).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
        // ...and it is the two channel scales concatenated, in order.
        expect(both).toEqual([...scaleForChannel('left'), ...scaleForChannel('right')]);
    });

    it('the scale is handed back as a fresh array, never a shared reference', () => {
        const a = scaleForChannel('left');
        a.push(99);
        expect(scaleForChannel('left')).toEqual([60, 62, 64, 65]);
    });

    it('each note is 300-350 ms long', () => {
        expect(NOTE_DURATION_S).toBeGreaterThanOrEqual(0.3);
        expect(NOTE_DURATION_S).toBeLessThanOrEqual(0.35);
        expect(NOTE_DURATION_S).toBe(0.32);
    });

    it('the attack and release are short compared with the note', () => {
        expect(NOTE_ATTACK_S).toBeLessThan(0.02);
        expect(NOTE_RELEASE_S).toBeLessThan(0.06);
        expect(NOTE_ATTACK_S + NOTE_RELEASE_S).toBeLessThan(NOTE_DURATION_S / 2);
    });

    it('the envelope stays inside the output ceiling for the whole note', () => {
        const peak = voiceGain(0.2, 1);
        const env = noteEnvelope(0, peak);
        const first = env[0]!;
        const last = env[env.length - 1]!;
        expect(Math.max(...env.map((pt) => pt.value))).toBeLessThanOrEqual(MAX_OUTPUT_GAIN);
        // It starts silent, peaks at the voice gain, and ends silent.
        expect(first.value).toBe(0);
        expect(Math.max(...env.map((pt) => pt.value))).toBeCloseTo(peak, 6);
        expect(last.value).toBe(0);
        // Every point is inside the note's own window, no bleed into the next.
        const end = last.time;
        expect(end).toBeLessThanOrEqual(NOTE_DURATION_S + 1e-9);
    });

    it('notes are scheduled back to back with no gap or overlap', () => {
        const start = 1;
        expect(noteStartTime(start, 0)).toBe(1);
        expect(noteStartTime(start, 1)).toBeCloseTo(start + NOTE_DURATION_S, 9);
        expect(noteStartTime(start, 3)).toBeCloseTo(start + 3 * NOTE_DURATION_S, 9);
    });

    it('the frequencies are the equal-tempered pitches of the briefed notes', () => {
        expect(scaleFrequenciesForChannel('left').map((f) => Math.round(f * 100) / 100)).toEqual([
            261.63, 293.66, 329.63, 349.23,
        ]);
        expect(scaleFrequenciesForChannel('right').map((f) => Math.round(f * 100) / 100)).toEqual([
            392.0, 440.0, 493.88, 523.25,
        ]);
    });

    it('left notes are all below right notes, so the channels are easy to tell apart', () => {
        const left = scaleFrequenciesForChannel('left');
        const right = scaleFrequenciesForChannel('right');
        expect(Math.max(...left)).toBeLessThan(Math.min(...right));
    });

    it('both is the full scale and its frequencies are ascending', () => {
        const freqs = scaleFrequenciesForChannel('both');
        expect(freqs).toHaveLength(8);
        expect(freqs.every((f, i) => i === 0 || f > freqs[i - 1]!)).toBe(true);
        expect(Math.round(freqs[0]! * 100) / 100).toBe(261.63);
        expect(Math.round(freqs[freqs.length - 1]! * 100) / 100).toBe(523.25);
    });

    it('the pan per channel is unchanged: left -1, right +1, both 0', () => {
        expect(panForChannel('left')).toBe(-1);
        expect(panForChannel('right')).toBe(1);
        expect(panForChannel('both')).toBe(0);
    });
});
