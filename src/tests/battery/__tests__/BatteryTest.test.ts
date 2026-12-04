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
        // BUG: a real `getBattery` is brand-checked. Detaching it (const g =
        // navigator.getBattery; g()) throws "Illegal invocation", so the stub
        // asserts the receiver too — every test in this file then fails if the
        // component ever calls it unbound again.
        Object.defineProperty(navigator, 'getBattery', {
            value: async function (this: unknown) {
                if (this !== navigator) {
                    throw new TypeError("Illegal invocation");
                }
                return fakeBattery;
            },
            configurable: true,
            writable: true,
        });
        reset();
    });

    afterEach(() => {
        delete (navigator as { getBattery?: unknown }).getBattery;
    });

    // BUG: the page showed "Failed to execute 'getBattery' on 'Navigator':
    // Illegal invocation" in headless Chromium, where the battery API works.
    it('calls getBattery bound to navigator', async () => {
        const BatteryTest = (await import('../BatteryTest.vue')).default;
        const wrapper = mountWithPlugins(BatteryTest);
        await new Promise(r => setTimeout(r, 0));
        // No error card, and a real level on the readout.
        expect(wrapper.find('[data-testid="battery-load-error"]').exists()).toBe(false);
        expect(wrapper.get('[data-testid="battery-level"]').text()).toContain('50');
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

    // R6: Infinity serialises to null in JSON, so the key vanished from the
    // published details. -1 is the "unknown" sentinel etaSeconds already uses.
    it('publishes -1, never Infinity, for unknown charge times', async () => {
        const BatteryTest = (await import('../BatteryTest.vue')).default;
        const wrapper = mountWithPlugins(BatteryTest);
        await new Promise(r => setTimeout(r, 0));
        // details are published with the verdict, so record one.
        await wrapper.get('[data-testid="skip-button"]').trigger('click');
        const details = getResult('battery')?.details ?? {};
        expect(details.chargingTimeSeconds).toBe(100);
        expect(details.dischargingTimeSeconds).toBe(-1);
        // The whole payload must survive a JSON round trip with the keys intact.
        const round = JSON.parse(JSON.stringify(details)) as Record<string, unknown>;
        expect(Object.keys(round)).toContain('dischargingTimeSeconds');
        expect(round.dischargingTimeSeconds).toBe(-1);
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

    it('shows the Chromium-only empty state with a Skip action when the API is missing', async () => {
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

    // B1: a desktop with no battery is the common case, not a fault. Neutral empty
    // state, no danger tone, and the same Skip action the dock offers.
    it('shows a neutral no-battery empty state when getBattery rejects', async () => {
        vi.resetModules();
        Object.defineProperty(navigator, 'getBattery', {
            value: () => Promise.reject(new Error('no battery')),
            configurable: true,
            writable: true,
        });
        const BatteryTest = (await import('../BatteryTest.vue')).default;
        const results = await import('@/core/results');
        results.reset();
        const wrapper = mountWithPlugins(BatteryTest);
        await new Promise(r => setTimeout(r, 0));
        await wrapper.vm.$nextTick();

        expect(wrapper.find('[data-testid="battery-no-battery"]').exists()).toBe(true);
        expect(wrapper.text()).toContain('No battery detected');
        expect(wrapper.text()).toContain('This is normal on desktop PCs.');
        // No alarm copy and no danger-toned callout for the common case.
        expect(wrapper.text()).not.toContain('Could not read the battery.');
        expect(wrapper.find('.kit-callout--danger').exists()).toBe(false);
        // The empty state carries a primary Skip: the same action the dock uses.
        const skip = wrapper.get('[data-testid="battery-no-battery"] [data-testid="no-battery-skip"]');
        expect(skip.text()).toContain('Skip this test');
        await skip.trigger('click');
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(results.getStatus('battery')).toBe('skipped');
    });

    // B1: a genuine API failure keeps its own, neutral-toned message.
    it('shows a distinct neutral-toned message for a genuine API error', async () => {
        vi.resetModules();
        Object.defineProperty(navigator, 'getBattery', {
            value: () => Promise.reject(new TypeError('Battery API failure')),
            configurable: true,
            writable: true,
        });
        const BatteryTest = (await import('../BatteryTest.vue')).default;
        const wrapper = mountWithPlugins(BatteryTest);
        await new Promise(r => setTimeout(r, 0));
        await wrapper.vm.$nextTick();

        expect(wrapper.find('[data-testid="battery-load-error"]').exists()).toBe(true);
        expect(wrapper.find('[data-testid="battery-no-battery"]').exists()).toBe(false);
        expect(wrapper.text()).toContain('Battery reading failed');
        // The thrown message is shown verbatim as the detail line.
        expect(wrapper.text()).toContain('Battery API failure');
        // Neutral tone: no danger callout, no red badge.
        expect(wrapper.find('.kit-callout--danger').exists()).toBe(false);
        expect(wrapper.find('.kit-badge--danger').exists()).toBe(false);
        expect(wrapper.find('[data-testid="load-error-skip"]').exists()).toBe(true);
    });

    // B2: the subtitle must fit on one line at 1440, so the copy is short.
    it('keeps the description short enough for one line at 1440', async () => {
        const en = (await import('../locales/en.json')).default;
        const es = (await import('../locales/es.json')).default;
        expect(en.description.length).toBeLessThanOrEqual(64);
        expect(es.description.length).toBeLessThanOrEqual(64);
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

    // Finding 4: `stableSince` was a plain `let`, so the computed that read it
    // was never invalidated and the pass suggestion could never fire on a steady
    // battery. Fake timers drive the 10 s stability window.
    it('offers a pass suggestion once a steady battery passes STABLE_MS', async () => {
        vi.useFakeTimers();
        try {
            // Earlier tests in this file call vi.resetModules(), so the component
            // and this test must take the SAME freshly imported results module —
            // a statically imported getResult would read a different store.
            const BatteryTest = (await import('../BatteryTest.vue')).default;
            const results = await import('@/core/results');
            results.reset();
            const wrapper = mountWithPlugins(BatteryTest);
            await vi.advanceTimersByTimeAsync(0);
            expect(results.getResult('battery')?.suggestion).toBeUndefined();

            // The battery never changes: the rate stays null, so the stability
            // timer is what must open the suggestion.
            await vi.advanceTimersByTimeAsync(10_000);
            expect(results.getResult('battery')?.suggestion?.reasonKey).toBe(
                'tests.battery.suggestOk',
            );
            expect(results.getResult('battery')?.suggestion?.verdict).toBe('pass');
            wrapper.unmount();
        } finally {
            vi.useRealTimers();
        }
    });

    it('offers no suggestion before the stability window elapses', async () => {
        vi.useFakeTimers();
        try {
            const BatteryTest = (await import('../BatteryTest.vue')).default;
            const results = await import('@/core/results');
            results.reset();
            const wrapper = mountWithPlugins(BatteryTest);
            await vi.advanceTimersByTimeAsync(0);
            await vi.advanceTimersByTimeAsync(9_000);
            expect(results.getResult('battery')?.suggestion).toBeUndefined();
            wrapper.unmount();
        } finally {
            vi.useRealTimers();
        }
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