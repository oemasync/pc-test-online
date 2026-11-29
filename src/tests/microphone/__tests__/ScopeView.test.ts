import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { mountWithPlugins } from '@/test-utils/mount';
import ScopeView from '../ScopeView.vue';

type Ctx = {
    fillStyle: string;
    strokeStyle: string;
    lineWidth: number;
    fillRect: Mock;
    clearRect: Mock;
    beginPath: Mock;
    moveTo: Mock;
    lineTo: Mock;
    stroke: Mock;
    drawImage: Mock;
};

function makeAnalyser(overrides: Partial<AnalyserNode> = {}): AnalyserNode {
    const base = {
        fftSize: 64,
        frequencyBinCount: 32,
        getFloatTimeDomainData: (arr: Float32Array) => {
            for (let i = 0; i < arr.length; i += 1) arr[i] = Math.sin(i / 3) * 0.5;
        },
        getByteFrequencyData: (arr: Uint8Array) => {
            for (let i = 0; i < arr.length; i += 1) arr[i] = 200 - i * 4;
        },
    };
    return { ...base, ...overrides } as unknown as AnalyserNode;
}

describe('ScopeView', () => {
    let contexts: Map<HTMLCanvasElement, Ctx>;

    beforeEach(() => {
        contexts = new Map();
        const makeCtx = (): Ctx => ({
            fillStyle: '',
            strokeStyle: '',
            lineWidth: 1,
            fillRect: vi.fn(),
            clearRect: vi.fn(),
            beginPath: vi.fn(),
            moveTo: vi.fn(),
            lineTo: vi.fn(),
            stroke: vi.fn(),
            drawImage: vi.fn(),
        });
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
            this: HTMLCanvasElement,
        ) {
            if (!contexts.has(this)) contexts.set(this, makeCtx());
            return contexts.get(this) as unknown as CanvasRenderingContext2D;
        });
        vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
            setTimeout(() => cb(performance.now()), 0) as unknown as number,
        );
        vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('renders one canvas with an accessible label per mode', async () => {
        const wrapper = mountWithPlugins(ScopeView, {
            props: { analyser: makeAnalyser(), mode: 'spectrogram', sampleRate: 48_000 },
        });
        expect(wrapper.findAll('canvas')).toHaveLength(1);
        expect(wrapper.get('canvas').attributes('role')).toBe('img');
        expect(wrapper.get('canvas').attributes('aria-label')).toContain('spectrogram');
        await wrapper.setProps({ mode: 'waveform' });
        expect(wrapper.get('canvas').attributes('aria-label')).toContain('waveform');
        wrapper.unmount();
    });

    it('paints the spectrum bars from the analyser data', async () => {
        const wrapper = mountWithPlugins(ScopeView, {
            props: { analyser: makeAnalyser(), mode: 'spectrum', sampleRate: 48_000 },
        });
        await new Promise((r) => setTimeout(r, 60));
        const ctx = contexts.get(wrapper.get('canvas').element as HTMLCanvasElement);
        expect(ctx?.fillRect).toHaveBeenCalled();
        expect(ctx?.clearRect).toHaveBeenCalled();
        wrapper.unmount();
    });

    it('draws the waveform with a rising-edge trigger', async () => {
        const wrapper = mountWithPlugins(ScopeView, {
            props: { analyser: makeAnalyser(), mode: 'waveform', sampleRate: 48_000 },
        });
        await new Promise((r) => setTimeout(r, 60));
        const ctx = contexts.get(wrapper.get('canvas').element as HTMLCanvasElement);
        expect(ctx?.lineTo).toHaveBeenCalled();
        expect(ctx?.stroke).toHaveBeenCalled();
        wrapper.unmount();
    });

    it('renders the spectrogram column by column', async () => {
        const wrapper = mountWithPlugins(ScopeView, {
            props: { analyser: makeAnalyser(), mode: 'spectrogram', sampleRate: 48_000 },
        });
        await new Promise((r) => setTimeout(r, 200));
        const ctx = contexts.get(wrapper.get('canvas').element as HTMLCanvasElement);
        // Columns are painted into an offscreen buffer, then composited.
        expect(ctx?.drawImage).toHaveBeenCalled();
        const painted = [...contexts.values()].some((c) => c.fillRect.mock.calls.length > 0);
        expect(painted).toBe(true);
        wrapper.unmount();
    });

    it('survives a null analyser', async () => {
        const wrapper = mountWithPlugins(ScopeView, {
            props: { analyser: null, mode: 'spectrum', sampleRate: 0 },
        });
        await new Promise((r) => setTimeout(r, 30));
        expect(wrapper.find('canvas').exists()).toBe(true);
        wrapper.unmount();
    });

    it('throttles to ~4 fps under reduced motion', async () => {
        vi.useFakeTimers();
        const original = window.matchMedia;
        const run = async (reduced: boolean): Promise<number> => {
            let frames = 0;
            vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
                frames += 1;
                if (frames > 63) return 0;
                return setTimeout(() => cb(frames * 16), 0) as unknown as number;
            });
            vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
            const getFloat = vi.fn((arr: Float32Array) => {
                for (let i = 0; i < arr.length; i += 1) arr[i] = 0.1;
            });
            vi.stubGlobal('matchMedia', () => ({
                matches: reduced,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
            }));
            const wrapper = mountWithPlugins(ScopeView, {
                props: { analyser: makeAnalyser({ getFloatTimeDomainData: getFloat }), mode: 'waveform', sampleRate: 48_000 },
            });
            await vi.runAllTimersAsync();
            wrapper.unmount();
            return getFloat.mock.calls.length;
        };
        const reducedCount = await run(true);
        const normalCount = await run(false);
        window.matchMedia = original;
        vi.useRealTimers();
        expect(reducedCount).toBeGreaterThanOrEqual(3);
        expect(reducedCount).toBeLessThanOrEqual(5);
        // The normal budget is 60 fps, so over 63 frames (~1 s) it must draw far
        // more often than the 4 fps reduced budget.
        expect(normalCount).toBeGreaterThan(reducedCount * 5);
    });
});