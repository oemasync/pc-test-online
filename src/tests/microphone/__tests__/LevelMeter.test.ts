import { describe, expect, it } from 'vitest';
import { mountWithPlugins } from '@/test-utils/mount';
import LevelMeter from '../LevelMeter.vue';

/**
 * The VU meter must light the cells that correspond to the level in dBFS.
 * These counts are the contract the technician reads: -36 dBFS is ~40% of a
 * 40-segment meter, -12 dBFS is ~80%, and the -60 dBFS floor lights nothing.
 *
 * A readout of -11.3 dBFS with 40 dark cells is the bug this pins: the level
 * prop and the lit cells have to agree, so the counts are checked against the
 * value the meter is fed, not against a hard-coded "looks about right".
 */
describe('LevelMeter lit cells', () => {
    function litCount(dbfs: number): number {
        const wrapper = mountWithPlugins(LevelMeter, {
            props: { dbfs, peakDbfs: dbfs, noiseFloorDbfs: null, clipEvents: 0 },
        });
        return wrapper.findAll('.kit-meter__cell--on').length;
    }

    /** The lit-cell count must land on `expected`, give or take one cell. */
    function expectLit(dbfs: number, expected: number): void {
        const lit = litCount(dbfs);
        expect(Math.abs(lit - expected), `${dbfs} dBFS lit ${lit} cells`).toBeLessThanOrEqual(1);
    }

    it('lights ~40% of 40 cells at -36 dBFS', () => {
        expectLit(-36, 16);
    });

    it('lights ~80% of 40 cells at -12 dBFS', () => {
        expectLit(-12, 32);
    });

    it('lights nothing at the -60 dBFS floor', () => {
        expectLit(-60, 0);
    });

    it('lights every cell at 0 dBFS', () => {
        expectLit(0, 40);
    });

    it('never reports a non-finite level in the readout', () => {
        const wrapper = mountWithPlugins(LevelMeter, {
            props: { dbfs: Number.NEGATIVE_INFINITY, peakDbfs: Number.NaN, noiseFloorDbfs: null, clipEvents: 0 },
        });
        const text = wrapper.get('.level-meter__readout').text();
        expect(text).not.toContain('Infinity');
        expect(text).not.toContain('NaN');
        expect(wrapper.findAll('.kit-meter__cell--on')).toHaveLength(0);
    });

    // M3: the unit belongs to a value. An empty reading is a bare dash.
    it('shows a bare dash with no unit while the level is empty', () => {
        const wrapper = mountWithPlugins(LevelMeter, {
            props: { dbfs: -100, peakDbfs: -100, noiseFloorDbfs: null, clipEvents: 0 },
        });
        expect(wrapper.get('.level-meter__readout').text()).toBe('—');
        expect(wrapper.get('.vu__peak').text()).toBe('Peak —');
    });

    it('shows the unit once a real level and peak exist', () => {
        const wrapper = mountWithPlugins(LevelMeter, {
            props: { dbfs: -18, peakDbfs: -6, noiseFloorDbfs: null, clipEvents: 0 },
        });
        expect(wrapper.get('.level-meter__readout').text()).toBe('-18.0 dBFS');
        expect(wrapper.get('.vu__peak').text()).toBe('Peak -6.0 dBFS');
    });
});
// A: the VU tick labels are text, so they must not use --color-text-4, which
// tokens.css marks decorative-only (2.56:1 in light, under the 4.5:1 floor).
// Scoped CSS is not in the rendered HTML, so the component's own style block is
// the thing under test.
describe('LevelMeter tick contrast', () => {
    it('colours the tick labels with text-3, never the decorative text-4', async () => {
        const source = await import('../LevelMeter.vue?raw');
        const style = source.default;
        const tickRule = style.slice(style.indexOf('.vu__tick {'));
        expect(tickRule).toContain('color: var(--color-text-3)');
        expect(style).not.toContain('color: var(--color-text-4)');
    });
});
