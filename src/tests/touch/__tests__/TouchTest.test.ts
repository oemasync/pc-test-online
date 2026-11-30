import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { mountWithPlugins } from '@/test-utils/mount';
import TouchTest from '../TouchTest.vue';
import { GRID_CELLS } from '../logic';

function setMaxTouchPoints(value: number): void {
    Object.defineProperty(navigator, 'maxTouchPoints', {
        value,
        configurable: true,
        writable: true,
    });
}

function pointerEvent(
    el: Element,
    type: string,
    id: number,
    x: number,
    y: number,
    pointerType = 'touch',
): void {
    el.dispatchEvent(
        new PointerEvent(type, {
            pointerId: id,
            pointerType,
            clientX: x,
            clientY: y,
            bubbles: true,
            cancelable: true,
            pressure: pointerType === 'pen' ? 0.6 : 0.5,
        }),
    );
}

describe('TouchTest component', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('shows the unsupported empty state on a non-touch device', async () => {
        setMaxTouchPoints(0);
        const wrapper = mountWithPlugins(TouchTest);
        await flushPromises();
        expect(wrapper.text()).toContain('No touch input detected');
        expect(wrapper.text()).toContain('This device reports zero touch points.');
        // No surface is rendered at all when the capability is missing.
        expect(wrapper.find('.ts__surface').exists()).toBe(false);
        wrapper.unmount();
    });

    it('mounts the surface and reports live coverage on a touch device', async () => {
        setMaxTouchPoints(5);
        const wrapper = mountWithPlugins(TouchTest);
        await flushPromises();

        const surface = wrapper.find('.ts__surface');
        expect(surface.exists()).toBe(true);
        expect(surface.attributes('touch-action')).toBeUndefined();
        expect(wrapper.text()).toContain('Touch points');

        pointerEvent(surface.element, 'pointerdown', 1, 10, 10);
        pointerEvent(surface.element, 'pointermove', 1, 120, 200);
        pointerEvent(surface.element, 'pointerup', 1, 120, 200);
        await flushPromises();

        // The metric tile for coverage must show a percentage now.
        expect(wrapper.text()).toMatch(/\d+%/);
        wrapper.unmount();
    });

    it('tracks the maximum number of simultaneous pointers', async () => {
        setMaxTouchPoints(5);
        const wrapper = mountWithPlugins(TouchTest);
        await flushPromises();
        const surface = wrapper.find('.ts__surface');

        pointerEvent(surface.element, 'pointerdown', 1, 10, 10);
        pointerEvent(surface.element, 'pointerdown', 2, 60, 60);
        await flushPromises();

        expect(wrapper.find('.ts__counter-value').text()).toBe('2');
        expect(wrapper.text()).toContain('2');
        wrapper.unmount();
    });

    it('reveals the pen panel only after a pen pointer is seen', async () => {
        setMaxTouchPoints(5);
        const wrapper = mountWithPlugins(TouchTest);
        await flushPromises();
        // The pen readout only exists once a stylus reports in; the metric row
        // always shows the pen-pressure key with a "No" value.
        expect(wrapper.find('.ts__pen').exists()).toBe(false);
        expect(wrapper.text()).toContain('No pen has been detected yet.');

        const surface = wrapper.find('.ts__surface');
        pointerEvent(surface.element, 'pointerdown', 9, 40, 40, 'pen');
        await flushPromises();

        expect(wrapper.find('.ts__pen').exists()).toBe(true);
        expect(wrapper.text()).toContain('Pen pressure');
        wrapper.unmount();
    });

    it('paints a covered cell and leaves its neighbour neutral', async () => {
        setMaxTouchPoints(5);
        const wrapper = mountWithPlugins(TouchTest);
        await flushPromises();
        const surface = wrapper.find('.ts__surface');

        // One pointer crossing the surface marks a handful of cells.
        pointerEvent(surface.element, 'pointerdown', 1, 10, 10);
        pointerEvent(surface.element, 'pointermove', 1, 120, 200);
        pointerEvent(surface.element, 'pointerup', 1, 120, 200);
        await flushPromises();

        const painted = wrapper.findAll('.ts__cell--painted');
        expect(painted.length).toBeGreaterThan(0);
        expect(painted.length).toBeLessThan(GRID_CELLS);
        // The unpainted remainder keeps the plain cell class only.
        expect(wrapper.findAll('.ts__cell').length - painted.length).toBeGreaterThan(0);
        expect(wrapper.find('.ts__cell:not(.ts__cell--painted)').exists()).toBe(true);

        // The neighbour assertion the audit asked for: at least one painted cell
        // sits directly beside an unpainted one, so the two states are adjacent
        // in the grid rather than merely both present somewhere.
        const flags = wrapper.findAll('.ts__cell').map((cell) => cell.classes().includes('ts__cell--painted'));
        const hasPaintedNeighbourPair = flags.some((paintedCell, index) => {
            if (!paintedCell) return false;
            const next = flags[index + 1];
            return next === false;
        });
        expect(hasPaintedNeighbourPair).toBe(true);
        wrapper.unmount();
    });

    it('shows an em dash for dead zones until Done is pressed, then the count', async () => {
        setMaxTouchPoints(5);
        const wrapper = mountWithPlugins(TouchTest);
        await flushPromises();
        const surface = wrapper.find('.ts__surface');

        // A short sweep: some cells painted, most still untouched.
        pointerEvent(surface.element, 'pointerdown', 1, 10, 10);
        pointerEvent(surface.element, 'pointermove', 1, 120, 200);
        pointerEvent(surface.element, 'pointerup', 1, 120, 200);
        await flushPromises();

        const painted = wrapper.findAll('.ts__cell--painted').length;
        expect(painted).toBeGreaterThan(0);
        expect(painted).toBeLessThan(GRID_CELLS);

        const deadZonesValue = (): string => {
            const row = wrapper
                .findAll('.tl__reading')
                .find((item) => item.find('.tl__reading-label').text() === 'Dead zones');
            if (!row) throw new Error('no Dead zones reading row');
            return row.find('.tl__reading-value').text();
        };

        // Mid-sweep the unpainted cells are not dead yet.
        expect(deadZonesValue()).toBe('—');

        const done = wrapper.findAll('.ts__bar button').find((button) => button.text() === 'Done');
        if (!done) throw new Error('no Done button');
        await done.trigger('click');
        await flushPromises();

        // After Done the count is the unpainted remainder.
        expect(deadZonesValue()).toBe(String(GRID_CELLS - painted));
        wrapper.unmount();
    });

    it('removes listeners on unmount', async () => {
        setMaxTouchPoints(5);
        const addSpy = vi.spyOn(HTMLElement.prototype, 'addEventListener');
        const removeSpy = vi.spyOn(HTMLElement.prototype, 'removeEventListener');

        const wrapper = mountWithPlugins(TouchTest);
        await flushPromises();
        wrapper.unmount();

        expect(addSpy).toHaveBeenCalled();
        expect(removeSpy).toHaveBeenCalled();

        addSpy.mockRestore();
        removeSpy.mockRestore();
    });
});