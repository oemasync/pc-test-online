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

    it('scrolls the waterfall left and paints the newest column at the right edge', async () => {
      const { default: ScopeView } = await import('../ScopeView.vue')
      const wrapper = mountWithPlugins(ScopeView, {
        props: { analyser: makeAnalyser(), mode: 'spectrogram', sampleRate: 48_000 },
      })
      await new Promise((r) => setTimeout(r, 200))
      const xs = [...contexts.values()].flatMap((c) =>
        c.fillRect.mock.calls.map((call) => (call[0] as number) + (call[2] as number)),
      )
      // Newest column sits at the right edge, not the left.
      expect(xs.length).toBeGreaterThan(0)
      expect(Math.max(...xs)).toBeGreaterThan(600)
      wrapper.unmount()
    })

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

    it('paints non-background magnitudes (integer FFT bins, not fractional)', async () => {
        // Regression: indexing with the fractional bin (data[2.13]) is
        // undefined, so every cell fell back to the background colour and the
        // canvas looked empty while the fake mic was beeping.
        const run = async (mode: 'spectrogram' | 'spectrum'): Promise<Set<string>> => {
            const wrapper = mountWithPlugins(ScopeView, {
                props: { analyser: makeAnalyser(), mode, sampleRate: 48_000 },
            });
            await new Promise((r) => setTimeout(r, mode === 'spectrogram' ? 200 : 60));
            const styles = new Set<string>();
            for (const ctx of contexts.values()) {
                for (const call of ctx.fillRect.mock.calls) {
                    void call;
                    styles.add(ctx.fillStyle);
                }
            }
            wrapper.unmount();
            return styles;
        };
        const spectrogram = await run('spectrogram');
        const spectrum = await run('spectrum');
        // The background is rgb(9, 9, 11) in dark; a live magnitude ramp must
        // produce at least one colour that is not the background.
        expect([...spectrogram].some((c) => c !== 'rgb(9, 9, 11)')).toBe(true);
        expect([...spectrum].some((c) => c !== 'rgb(9, 9, 11)')).toBe(true);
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