import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mountWithPlugins } from '@/test-utils/mount';
import { reset, getResult } from '@/core/results';

describe('BatteryTest', () => {
    let listeners: Record<string, Set<() => void>>;
    let fakeBattery: {
        charging: boolean;
        chargingTime: number;
        dischargingTime: number;
        level: number;
        addEventListener: (t: string, cb: () => void) => void;
        removeEventListener: (t: string, cb: () => void) => void;
    };

    beforeEach(() => {
        listeners = {};
        fakeBattery = {
            charging: true,
            chargingTime: 100,
            dischargingTime: Infinity,
            level: 0.5,
            addEventListener: (t, cb) => {
                if (!listeners[t]) listeners[t] = new Set();
                listeners[t].add(cb);
            },
            removeEventListener: (t, cb) => {
                listeners[t]?.delete(cb);
            },
        };
        Object.defineProperty(navigator, 'getBattery', {
            value: async () => fakeBattery,
            configurable: true,
            writable: true,
        });
        reset();
    });

    afterEach(() => {
        delete (navigator as { getBattery?: unknown }).getBattery;
    });

    it('renders the charge level in the big readout', async () => {
        const BatteryTest = (await import('../BatteryTest.vue')).default;
        const wrapper = mountWithPlugins(BatteryTest);
        await new Promise(r => setTimeout(r, 0));
        expect(wrapper.get('[data-testid="battery-level"]').text()).toContain('50');
    });

    it('publishes the battery metrics with the right labelKeys', async () => {
        const BatteryTest = (await import('../BatteryTest.vue')).default;
        const wrapper = mountWithPlugins(BatteryTest);
        await new Promise(r => setTimeout(r, 0));
        const stored = getResult('battery')?.metrics ?? [];
        const keys = stored.map(m => m.key);
        expect(keys).toEqual(['level', 'charging', 'timeToFull', 'timeToEmpty', 'drainRate']);
        for (const m of stored) {
            expect(m.labelKey).toBe(`tests.battery.metrics.${m.key}`);
        }
        void wrapper;
    });

    it('registers all four battery event listeners', async () => {
        const BatteryTest = (await import('../BatteryTest.vue')).default;
        mountWithPlugins(BatteryTest);
        await new Promise(r => setTimeout(r, 0));
        for (const evt of ['levelchange', 'chargingchange', 'chargingtimechange', 'dischargingtimechange']) {
            expect(listeners[evt]?.size ?? 0).toBeGreaterThan(0);
        }
    });

    it('updates readouts on levelchange', async () => {
        const BatteryTest = (await import('../BatteryTest.vue')).default;
        const wrapper = mountWithPlugins(BatteryTest);
        await new Promise(r => setTimeout(r, 0));
        fakeBattery.level = 0.75;
        listeners.levelchange?.forEach(cb => cb());
        await wrapper.vm.$nextTick();
        expect(wrapper.get('[data-testid="battery-level"]').text()).toContain('75');
    });

    it('shows the unsupported empty state with a Skip action', async () => {
        vi.resetModules();
        delete (navigator as { getBattery?: unknown }).getBattery;
        const BatteryTest = (await import('../BatteryTest.vue')).default;
        const results = await import('@/core/results');
        results.reset();
        const wrapper = mountWithPlugins(BatteryTest);
        expect(wrapper.find('[data-testid="battery-unsupported"]').exists()).toBe(true);
        expect(wrapper.text()).toContain('Chromium-only');
        await wrapper.get('[data-testid="skip-button"]').trigger('click');
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(results.getStatus('battery')).toBe('skipped');
    });

    it('offers no suggestion while the readings are still settling', async () => {
        const BatteryTest = (await import('../BatteryTest.vue')).default;
        mountWithPlugins(BatteryTest);
        await new Promise(r => setTimeout(r, 0));
        // The 10 s stability window has not elapsed, so there is no verdict
        // to conclude and the suggestion must stay empty.
        expect(getResult('battery')?.suggestion).toBeUndefined();
    });

    it('draws the sparkline polyline once there are two samples', async () => {
        const BatteryTest = (await import('../BatteryTest.vue')).default;
        const wrapper = mountWithPlugins(BatteryTest);
        await new Promise(r => setTimeout(r, 0));
        // One reading is not enough for a line: the dashed baseline stands in.
        expect(wrapper.find('[data-testid="battery-sparkline"]').exists()).toBe(false);
        expect(wrapper.find('[data-testid="battery-baseline"]').exists()).toBe(true);
        // A second levelchange gives two samples.
        fakeBattery.level = 0.7;
        listeners.levelchange?.forEach(cb => cb());
        await wrapper.vm.$nextTick();
        const spark = wrapper.find('[data-testid="battery-sparkline"]');
        expect(spark.exists()).toBe(true);
        expect(spark.find('polyline').exists()).toBe(true);
        expect(wrapper.find('[data-testid="battery-baseline"]').exists()).toBe(false);
    });

    it('omits the unit from the level metric when there is no reading', async () => {
        vi.resetModules();
        delete (navigator as { getBattery?: unknown }).getBattery;
        const BatteryTest = (await import('../BatteryTest.vue')).default;
        const results = await import('@/core/results');
        results.reset();
        mountWithPlugins(BatteryTest);
        await new Promise(r => setTimeout(r, 0));
        const level = (results.getResult('battery')?.metrics ?? []).find(m => m.key === 'level');
        expect(level?.value).toBeNull();
        expect(level?.unit).toBeUndefined();
    });

    it('removes listeners on unmount', async () => {
        const BatteryTest = (await import('../BatteryTest.vue')).default;
        const wrapper = mountWithPlugins(BatteryTest);
        await new Promise(r => setTimeout(r, 0));
        expect(listeners.levelchange?.size ?? 0).toBeGreaterThan(0);
        for (const evt of ['levelchange', 'chargingchange', 'chargingtimechange', 'dischargingtimechange']) {
            expect(listeners[evt]?.size ?? 0).toBeGreaterThan(0);
        }
        wrapper.unmount();
        for (const evt of ['levelchange', 'chargingchange', 'chargingtimechange', 'dischargingtimechange']) {
            expect(listeners[evt]?.size ?? 0).toBe(0);
        }
    });
});

describe('BatteryTest unmount during pending getBattery', () => {
    it('does not attach listeners if unmounted before resolve', async () => {
        let resolveBattery: (b: unknown) => void = () => {};
        const batteryPromise = new Promise((res) => { resolveBattery = res });
        const addEventListener = vi.fn();
        const fakeBattery = {
            charging: true,
            chargingTime: 100,
            dischargingTime: Infinity,
            level: 0.5,
            addEventListener,
            removeEventListener: vi.fn(),
        };
        Object.defineProperty(navigator, 'getBattery', {
            value: () => batteryPromise,
            configurable: true,
            writable: true,
        });
        reset();
        const BatteryTest = (await import('../BatteryTest.vue')).default;
        const wrapper = mountWithPlugins(BatteryTest);
        wrapper.unmount();
        resolveBattery(fakeBattery);
        await new Promise((r) => setTimeout(r, 0));
        expect(addEventListener).not.toHaveBeenCalled();
        delete (navigator as { getBattery?: unknown }).getBattery;
    });
});