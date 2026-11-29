import { describe, expect, it } from 'vitest';
import { mountWithPlugins } from '@/test-utils/mount';
import LevelMeter from '../LevelMeter.vue';

/**
 * The VU meter must light the cells that correspond to the level in dBFS.
 * These counts are the contract the technician reads: -36 dBFS is ~40% of a
 * 40-segment meter, -12 dBFS is ~80%, and the -60 dBFS floor lights nothing.
 */
describe('LevelMeter lit cells', () => {
    function litCount(dbfs: number): number {
        const wrapper = mountWithPlugins(LevelMeter, {
            props: { dbfs, peakDbfs: dbfs, noiseFloorDbfs: null, clipEvents: 0 },
        });
        return wrapper.findAll('.kit-meter__cell--on').length;
    }

    it('lights ~40% of 40 cells at -36 dBFS', () => {
        expect(litCount(-36)).toBe(16);
    });

    it('lights ~80% of 40 cells at -12 dBFS', () => {
        expect(litCount(-12)).toBe(32);
    });

    it('lights nothing at the -60 dBFS floor', () => {
        expect(litCount(-60)).toBe(0);
    });

    it('lights every cell at 0 dBFS', () => {
        expect(litCount(0)).toBe(40);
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
});