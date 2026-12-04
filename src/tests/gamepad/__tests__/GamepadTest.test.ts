import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { mountWithPlugins } from '@/test-utils/mount';
import GamepadTest from '../GamepadTest.vue';

/** Run one animation frame and let Vue flush the DOM. */
async function runFrame(): Promise<void> {
    await new Promise<void>(resolve => {
        requestAnimationFrame(() => resolve());
    });
    await flushPromises();
    await flushPromises();
}

function fakePad(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        index: 0,
        id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)',
        connected: true,
        mapping: 'standard',
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })),
        axes: [0, 0, 0, 0],
        timestamp: 0,
        vibrationActuator: { playEffect: async () => 'complete' },
        ...overrides,
    };
}

function stubGamepads(pads: (Record<string, unknown> | null)[]): void {
    Object.defineProperty(navigator, 'getGamepads', {
        value: () => pads,
        configurable: true,
        writable: true,
    });
}

describe('GamepadTest', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('shows the connect prompt once when no pad is available', () => {
        stubGamepads([null]);

        const wrapper = mountWithPlugins(GamepadTest);
        // The stage empty state owns this copy; a second one in a callout under
        // the stage read as two empty states.
        const copies = wrapper.text().split('No controller detected yet.').length - 1
        expect(copies).toBe(1);
        expect(wrapper.text()).toContain('Bluetooth controllers must be paired with your PC first.');
        wrapper.unmount();
    });

    // G1: the empty state is centred and offers a real disclosure instead of a
    // decorative pulse ring.
    it('centres the empty state and offers a connect disclosure', () => {
        stubGamepads([null]);

        const wrapper = mountWithPlugins(GamepadTest);
        const stage = wrapper.get('.gp__stage--empty');
        expect(stage.text()).toContain('How to connect a controller');
        // The three steps are in the collapsed disclosure.
        const details = wrapper.get('.gp__connect');
        expect(details.findAll('.gp__connect-list li')).toHaveLength(3);
        // The decorative pulse ring is gone.
        expect(wrapper.find('.gp__hint').exists()).toBe(false);
        wrapper.unmount();
    });

    it('renders no controls card and no Connection section without a pad', () => {
        stubGamepads([null]);

        const wrapper = mountWithPlugins(GamepadTest);
        // TestLayout draws the toolbar whenever the controls slot is provided, so
        // an empty one shows up as a bordered pill with nothing in it.
        expect(wrapper.find('.gp__controls').exists()).toBe(false);
        expect(wrapper.find('.tl__toolbar').exists()).toBe(false);
        expect(wrapper.text()).not.toContain('Connection');
        expect(wrapper.text()).not.toContain('Release the stick and hold it still to record drift.');
        wrapper.unmount();
    });

    it('renders the controls card and the Connection section once a pad is present', async () => {
        stubGamepads([fakePad()]);

        const wrapper = mountWithPlugins(GamepadTest);
        await flushPromises();

        expect(wrapper.find('.gp__controls').exists()).toBe(true);
        expect(wrapper.find('.tl__toolbar').exists()).toBe(true);
        expect(wrapper.text()).toContain('Connection');
        expect(wrapper.text()).toContain('Release the stick and hold it still to record drift.');
        wrapper.unmount();
    });

    /** The Readings row for one metric, by its visible label. */
    function reading(wrapper: ReturnType<typeof mountWithPlugins>, label: string) {
        return wrapper.findAll('.tl__reading').find((row) => row.text().includes(label));
    }

    it('reads Vibration as an em dash and shows no vibration callout without a pad', () => {
        stubGamepads([null]);

        const wrapper = mountWithPlugins(GamepadTest);
        const row = reading(wrapper, 'Vibration');
        expect(row, 'a Vibration reading row').toBeTruthy();
        expect(row!.text()).toContain('—');
        expect(row!.text()).not.toContain('Unsupported');
        // The callout only makes sense for a connected pad with no actuator.
        expect(wrapper.text()).not.toContain('Rumble isn’t available for this controller in this browser.');
        expect(wrapper.text()).not.toContain("Rumble isn't available for this controller in this browser.");
        wrapper.unmount();
    });

    it('reads Vibration as Unsupported and shows the callout for a pad with no actuator', async () => {
        const pad = fakePad();
        delete (pad as { vibrationActuator?: unknown }).vibrationActuator;
        stubGamepads([pad]);

        const wrapper = mountWithPlugins(GamepadTest);
        await flushPromises();

        const row = reading(wrapper, 'Vibration');
        expect(row!.text()).toContain('Unsupported');
        expect(wrapper.text()).toContain("Rumble isn't available for this controller in this browser.");
        wrapper.unmount();
    });

    it('reads Vibration as a verdict and shows no callout for a pad with an actuator', async () => {
        stubGamepads([fakePad()]);

        const wrapper = mountWithPlugins(GamepadTest);
        await flushPromises();

        const row = reading(wrapper, 'Vibration');
        expect(row!.text()).toContain('No');
        expect(row!.text()).not.toContain('Unsupported');
        expect(wrapper.text()).not.toContain("Rumble isn't available for this controller in this browser.");
        wrapper.unmount();
    });

    it('cancels animation-frame polling on unmount', () => {
        const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame');
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 42);
        const removeSpy = vi.spyOn(window, 'removeEventListener');

        stubGamepads([null]);

        const wrapper = mountWithPlugins(GamepadTest);
        wrapper.unmount();

        expect(cancelSpy).toHaveBeenCalled();
        expect(removeSpy).toHaveBeenCalledWith('gamepadconnected', expect.any(Function));
        expect(removeSpy).toHaveBeenCalledWith('gamepaddisconnected', expect.any(Function));
    });

    it('renders the standard controller visual once a pad is present', async () => {
        stubGamepads([fakePad()]);

        const wrapper = mountWithPlugins(GamepadTest);
        await flushPromises();

        expect(wrapper.text()).toContain('Standard mapping');
        expect(wrapper.find('svg.cv__svg').exists()).toBe(true);
        // Buttons tested metric reads 0 / 17 before any input.
        expect(wrapper.text()).toMatch(/0\s*\/\s*17/);
        wrapper.unmount();
    });

    it('falls back to the generic grid for a non-standard mapping', async () => {
        stubGamepads([fakePad({ mapping: '', buttons: [{ pressed: false, value: 0, touched: false }] })]);

        const wrapper = mountWithPlugins(GamepadTest);
        await flushPromises();

        expect(wrapper.text()).toContain('Generic mapping');
        expect(wrapper.find('.cv__grid').exists()).toBe(true);
        expect(wrapper.find('svg.cv__svg').exists()).toBe(false);
        wrapper.unmount();
    });

    it('marks a pressed button as tested and lights it', async () => {
        const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false }));
        buttons[0] = { pressed: true, value: 1, touched: true };
        stubGamepads([fakePad({ buttons })]);

        const wrapper = mountWithPlugins(GamepadTest);
        await flushPromises();
        // The rAF poll is what samples the pad; drive it explicitly.
        await runFrame();

        expect(wrapper.text()).toMatch(/1\s*\/\s*17/);
        expect(wrapper.find('.cv__tile--active').exists()).toBe(true);
        wrapper.unmount();
    });

    // The deadzone selector used to be plumbed into drift detection and the
    // drawn circle but not into the plotted position: applyDeadzone was called
    // with a hard-coded 0, so the stick dot ignored the control entirely.
    it('plots the stick position with the selected deadzone applied', async () => {
        stubGamepads([fakePad({ axes: [0.12, 0, 0, 0] })]);

        const wrapper = mountWithPlugins(GamepadTest);
        await flushPromises();
        await runFrame();

        // 15% is the default: a 12% offset is inside it, so the dot is centred.
        const stick = () => wrapper.get('.sp__canvas').attributes('aria-label');
        expect(stick()).toContain('position 0.00, 0.00');

        // Select 10%: 12% is now outside the deadzone and must reach the readout.
        const ten = wrapper.findAll('[role="radio"]').find((r) => r.text() === '10%');
        expect(ten, 'the 10% deadzone option').toBeTruthy();
        await ten!.trigger('click');
        await flushPromises();
        await runFrame();

        expect(stick()).toContain('position 0.12, 0.00');
        wrapper.unmount();
    });

});
