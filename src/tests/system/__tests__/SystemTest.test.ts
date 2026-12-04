import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mountWithPlugins } from '@/test-utils/mount';
import { reset, getResult } from '@/core/results';

describe('SystemTest', () => {
    let loseContextCalled = false;

    beforeEach(() => {
        loseContextCalled = false;
        const fakeGl = {
            getExtension: (name: string) => {
                if (name === 'WEBGL_debug_renderer_info') {
                    return { UNMASKED_RENDERER_WEBGL: 1, UNMASKED_VENDOR_WEBGL: 2 };
                }
                if (name === 'WEBGL_lose_context') {
                    return {
                        loseContext: () => {
                            loseContextCalled = true;
                        },
                    };
                }
                return null;
            },
            getParameter: (p: number) => {
                if (p === 1)
                    return 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0)';
                if (p === 2) return 'NVIDIA';
                return null;
            },
        };
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
            fakeGl as unknown as RenderingContext
        );
        Object.defineProperty(navigator, 'storage', {
            value: { estimate: async () => ({ usage: 1000, quota: 1000000 }) },
            configurable: true,
        });
        Object.defineProperty(navigator, 'connection', {
            value: { effectiveType: '4g', downlink: 10, rtt: 50 },
            configurable: true,
        });
        Object.defineProperty(navigator, 'deviceMemory', { value: 8, configurable: true });
        reset();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('renders the GPU renderer from the WebGL string', async () => {
        const SystemTest = (await import('../SystemTest.vue')).default;
        const wrapper = mountWithPlugins(SystemTest);
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        expect(wrapper.text()).toContain('NVIDIA GeForce RTX 3060');
    });

    // Y1: Readings is a four-row summary (CPU threads, Memory, GPU, Browser), not
    // a third copy of every detail card.
    it('publishes a four-row Readings summary with correct labelKeys', async () => {
        const SystemTest = (await import('../SystemTest.vue')).default;
        const wrapper = mountWithPlugins(SystemTest);
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        const stored = getResult('system')?.metrics ?? [];
        const keys = stored.map(m => m.key);
        expect(keys).toEqual(['cpuThreads', 'memoryGb', 'gpu', 'browser']);
        for (const m of stored) {
            expect(m.labelKey).toBe(`tests.system.metrics.${m.key}`);
        }
        // The aside renders exactly the summary rows, no more.
        expect(wrapper.findAll('.tl__reading')).toHaveLength(4);
        void wrapper;
    });

    // Y2: a summary value is plain text; info-blue would be decoration.
    it('renders every Readings value in the normal text colour', async () => {
        const SystemTest = (await import('../SystemTest.vue')).default;
        const wrapper = mountWithPlugins(SystemTest);
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        const tones = (getResult('system')?.metrics ?? []).map(m => m.tone ?? 'neutral');
        expect(tones.every(t => t === 'neutral')).toBe(true);
        const colours = wrapper.findAll('.tl__reading-value').map(n => n.attributes('style') ?? '');
        expect(colours).toHaveLength(4);
        expect(colours.every(c => c.includes('var(--color-text)'))).toBe(true);
    });

    // Y3: the battery feature row is about the API being present, not the hardware.
    it('words the battery feature as an available API, not supported hardware', async () => {
        const SystemTest = (await import('../SystemTest.vue')).default;
        const wrapper = mountWithPlugins(SystemTest);
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        const batteryRow = wrapper
            .findAll('.features__item')
            .find(li => li.text().includes('Battery'));
        expect(batteryRow, 'a Battery feature row').toBeTruthy();
        expect(batteryRow!.text()).toContain('available');
        expect(batteryRow!.text()).not.toContain('Supported');
    });

    // Y4: the color gamut shows the standard name, not the raw CSS keyword.
    it('formats the color gamut as a standard name', async () => {
        const SystemTest = (await import('../SystemTest.vue')).default;
        const wrapper = mountWithPlugins(SystemTest);
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        const gamutRow = wrapper.findAll('.rows__row').find(r => r.text().includes('Color gamut'));
        expect(gamutRow, 'a Color gamut row').toBeTruthy();
        expect(gamutRow!.text()).toContain('sRGB');
        expect(gamutRow!.text()).not.toContain('srgb');
    });

    // Y5: the copy button sits with the label, so it cannot crowd a wrapped value.
    it('places the GPU copy button next to the label', async () => {
        const SystemTest = (await import('../SystemTest.vue')).default;
        const wrapper = mountWithPlugins(SystemTest);
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        const gpuRow = wrapper.findAll('.rows__row').find(r => r.text().includes('GPU renderer'));
        expect(gpuRow, 'a GPU renderer row').toBeTruthy();
        const label = gpuRow!.find('dt');
        expect(label.find('[data-testid="copy-gpu"]').exists()).toBe(true);
        // The value cell holds only the value.
        expect(gpuRow!.find('dd').find('button').exists()).toBe(false);
    });

    // Y6: "Copy all as text" is a secondary button in the stage toolbar row.
    it('shows Copy all as text as a secondary stage action', async () => {
        const SystemTest = (await import('../SystemTest.vue')).default;
        const wrapper = mountWithPlugins(SystemTest);
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        const btn = wrapper.get('[data-testid="copy-all"]');
        expect(btn.classes()).toContain('kit-button--secondary');
        expect(btn.text()).toContain('Copy all as text');
        expect(wrapper.find('.stage__hero').exists()).toBe(true);
    });

    it('offers a pass suggestion once data is loaded', async () => {
        const SystemTest = (await import('../SystemTest.vue')).default;
        mountWithPlugins(SystemTest);
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        expect(getResult('system')?.suggestion?.reasonKey).toBe('tests.system.suggestOk');
    });

    it('renders a feature support grid', async () => {
        const SystemTest = (await import('../SystemTest.vue')).default;
        const wrapper = mountWithPlugins(SystemTest);
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        expect(wrapper.find('.features').exists()).toBe(true);
        expect(wrapper.findAll('.features__item').length).toBeGreaterThan(10);
    });

    // Finding 5: collect() published a live reading and a pass suggestion after
    // unmount, because the `then` had no disposed guard. Here getHighEntropyValues
    // is held pending, the component is unmounted, and only then does it resolve.
    it('publishes nothing when unmounted during a pending collect()', async () => {
        let resolveEntropy: (v: Record<string, string>) => void = () => {};
        const entropy = new Promise<Record<string, string>>((res) => {
            resolveEntropy = res;
        });
        Object.defineProperty(navigator, 'userAgentData', {
            value: { getHighEntropyValues: () => entropy },
            configurable: true,
        });
        reset();
        const SystemTest = (await import('../SystemTest.vue')).default;
        const wrapper = mountWithPlugins(SystemTest);
        // No verdict while collection is in flight.
        expect(getResult('system')?.suggestion).toBeUndefined();
        wrapper.unmount();
        resolveEntropy({ platform: 'Linux', platformVersion: '6.0', architecture: 'x86', bitness: '64', model: '', fullVersionList: '' });
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        // The late collect() publishes no pass suggestion for a page that is
        // gone: without the disposed guard the `then` wrote one here.
        expect(getResult('system')?.suggestion).toBeUndefined();
        delete (navigator as { userAgentData?: unknown }).userAgentData;
    });

    it('releases the WebGL context on unmount', async () => {
        const SystemTest = (await import('../SystemTest.vue')).default;
        const wrapper = mountWithPlugins(SystemTest);
        await new Promise(r => setTimeout(r, 0));
        await new Promise(r => setTimeout(r, 0));
        wrapper.unmount();
        expect(loseContextCalled).toBe(true);
    });
});