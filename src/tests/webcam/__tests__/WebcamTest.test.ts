import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';

import { mountWithPlugins } from '@/test-utils/mount';
import WebcamTest from '../WebcamTest.vue';
import { i18n } from '@/i18n';
import { getAllResults } from '@/core/results';

// These tests drive the component's real requestAnimationFrame loop and real
// timers; on a loaded host the default 5 s wall clock expires first, which
// shows up as TestTimeoutError rather than a bad assertion. No assertion is
// relaxed by this.
vi.setConfig({ testTimeout: 30_000 });

type Ctx = Record<string, unknown> & {
    getImageData: ReturnType<typeof vi.fn>;
    drawImage: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    restore: ReturnType<typeof vi.fn>;
    translate: ReturnType<typeof vi.fn>;
    scale: ReturnType<typeof vi.fn>;
};

function installCtx(map: Map<HTMLCanvasElement, Ctx>, pixel = 90): void {
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientWidth', {
        configurable: true,
        get: () => 640,
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientHeight', {
        configurable: true,
        get: () => 360,
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
        configurable: true,
        value: vi.fn(function (this: HTMLCanvasElement) {
            if (!map.has(this)) {
                map.set(this, {
                    drawImage: vi.fn(),
                    save: vi.fn(),
                    restore: vi.fn(),
                    translate: vi.fn(),
                    scale: vi.fn(),
                    fillRect: vi.fn(),
                    clearRect: vi.fn(),
                    getImageData: vi.fn(() => ({
                        data: new Uint8ClampedArray(160 * 90 * 4).fill(pixel),
                    })),
                });
            }
            return map.get(this);
        }),
    });
}

function installVideo(): void {
    Object.defineProperty(HTMLVideoElement.prototype, 'play', {
        configurable: true,
        writable: true,
        value: vi.fn().mockResolvedValue(undefined),
    });
    Object.defineProperty(HTMLVideoElement.prototype, 'srcObject', {
        configurable: true,
        writable: true,
        value: null,
    });
    Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, value: 1280 });
    Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, value: 720 });
    Object.defineProperty(HTMLVideoElement.prototype, 'requestVideoFrameCallback', {
        configurable: true,
        writable: true,
        value: vi.fn((cb: (now: number) => void) => setTimeout(() => cb(performance.now()), 16)),
    });
    Object.defineProperty(HTMLVideoElement.prototype, 'cancelVideoFrameCallback', {
        configurable: true,
        writable: true,
        value: vi.fn(),
    });
    Object.defineProperty(URL, 'createObjectURL', {
        configurable: true,
        writable: true,
        value: vi.fn(() => 'blob:snap'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
        configurable: true,
        writable: true,
        value: vi.fn(),
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
        configurable: true,
        writable: true,
        value: vi.fn((cb: (b: Blob) => void) => cb(new Blob(['x'], { type: 'image/png' }))),
    });
}

function installMedia(options: {
    devices?: Array<{ deviceId: string; label: string }>;
    error?: Error;
    pending?: Promise<unknown>;
    track?: Record<string, unknown>;
} = {}) {
    const track = {
        kind: 'video',
        label: 'Fake Camera',
        readyState: 'live',
        muted: false,
        enabled: true,
        getSettings: () => ({
            width: 1280,
            height: 720,
            frameRate: 30,
            aspectRatio: 16 / 9,
            facingMode: 'user',
            deviceId: 'cam-1',
            groupId: 'group-1',
            ...(options.track ?? {}),
        }),
        getCapabilities: () => ({
            width: { min: 320, max: 3840 },
            height: { min: 240, max: 2160 },
            frameRate: { min: 15, max: 60 },
        }),
        stop: vi.fn(),
        addEventListener: vi.fn(),
    };
    const stream = {
        getVideoTracks: () => [track],
        getTracks: () => [track],
        getAudioTracks: () => [],
        addEventListener: vi.fn(),
    };
    const md = {
        getUserMedia: vi.fn((constraints?: MediaStreamConstraints) => {
            void constraints;
            if (options.pending) return options.pending;
            if (options.error) return Promise.reject(options.error);
            return Promise.resolve(stream);
        }),
        enumerateDevices: vi.fn().mockResolvedValue(
            (options.devices ?? [{ deviceId: 'cam-1', label: 'Fake Camera' }]).map((d) => ({
                deviceId: d.deviceId,
                label: d.label,
                kind: 'videoinput',
                groupId: 'group-1',
            })),
        ),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    };
    Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        writable: true,
        value: md,
    });
    return { stream, track, md };
}

async function openCamera(wrapper: ReturnType<typeof mountWithPlugins>): Promise<void> {
    await flushPromises();
    await wrapper.get('[data-testid="allow-camera-button"]').trigger('click');
    await flushPromises();
    await new Promise((r) => setTimeout(r, 250));
    await flushPromises();
}

describe('WebcamTest', () => {
    let contexts: Map<HTMLCanvasElement, Ctx>;

    beforeEach(() => {
        i18n.global.locale.value = 'en';
        contexts = new Map();
        installVideo();
        installCtx(contexts);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('shows the permission empty state with the privacy sentence', () => {
        installMedia({ devices: [] });
        const wrapper = mountWithPlugins(WebcamTest);
        const empty = wrapper.get('.kit-empty');
        expect(empty.text()).toContain('Allow camera access');
        expect(empty.text()).toContain('never leaves your device');
        expect(wrapper.find('[data-testid="allow-camera-button"]').exists()).toBe(true);
        wrapper.unmount();
    });

    it('names the camera select placeholder instead of rendering it blank', () => {
        installMedia({ devices: [] });
        const wrapper = mountWithPlugins(WebcamTest);
        const select = wrapper.get('[data-testid="camera-select"] select');
        const options = select.findAll('option');
        expect(options).toHaveLength(1);
        expect(options[0]!.text()).toBe('Default camera');
        // Nothing can be chosen before the devices are enumerated.
        expect(select.attributes('disabled')).toBeDefined();
        expect(options[0]!.text().trim().length).toBeGreaterThan(0);
        wrapper.unmount();
    });

    it('keeps every pre-data reading neutral with no unit and no verdict', () => {
        installMedia({ devices: [] });
        const wrapper = mountWithPlugins(WebcamTest);
        const metrics = getAllResults().webcam?.metrics ?? [];
        const byKey = new Map(metrics.map((m) => [m.key, m]));
        // No stream yet: nothing has been measured, so nothing may be tinted.
        expect(byKey.get('measuredFps')?.value).toBeNull();
        expect(byKey.get('measuredFps')?.tone).toBe('neutral');
        expect(byKey.get('brightness')?.value).toBeNull();
        expect(byKey.get('brightness')?.unit).toBeUndefined();
        expect(byKey.get('brightness')?.tone).toBe('neutral');
        expect(byKey.get('sharpness')?.tone).toBe('neutral');
        // W1: an empty reading is a bare dash, not a coloured one.
        expect(wrapper.text()).toContain('Measured FPS—');
        expect(wrapper.text()).toContain('Brightness—');
        wrapper.unmount();
    });

    it('offers the ranges only after access and never claims unavailable early', () => {
        installMedia({ devices: [] });
        const wrapper = mountWithPlugins(WebcamTest);
        const card = wrapper.findAll('.cam__card').find((c) => c.text().includes('Supported ranges'));
        expect(card).toBeTruthy();
        expect(card!.text()).toContain('Available after you enable the camera');
        expect(card!.text()).not.toContain('not available');
        expect(card!.text()).not.toContain('Granted:');
        wrapper.unmount();
    });

    it('disables the snapshot control until the stream runs, naming the reason', async () => {
        installMedia();
        const wrapper = mountWithPlugins(WebcamTest);
        const before = wrapper.get('[data-testid="snapshot-button"]');
        expect(before.attributes('disabled')).toBeDefined();
        expect(before.attributes('aria-label')).toBe(
            'Take snapshot — available once the camera is running',
        );

        await openCamera(wrapper);
        const after = wrapper.get('[data-testid="snapshot-button"]');
        expect(after.attributes('disabled')).toBeUndefined();
        expect(after.attributes('aria-label')).toBe('Take snapshot');
        wrapper.unmount();
    });

    it('reports the module metrics with the labelKey convention', async () => {
        installMedia();
        const wrapper = mountWithPlugins(WebcamTest);
        await openCamera(wrapper);

        const metrics = getAllResults().webcam?.metrics ?? [];
        expect(metrics.map((m) => m.key)).toEqual([
            'resolution',
            'measuredFps',
            'reportedFps',
            'aspectRatio',
            'brightness',
            'sharpness',
            'facingMode',
            'deviceCount',
        ]);
        for (const metric of metrics) {
            expect(metric.labelKey).toBe(`tests.webcam.metrics.${metric.key}`);
        }
        expect(metrics.find((m) => m.key === 'resolution')?.value).toBe('1280×720');
        expect(wrapper.text()).toContain('1280×720');
        wrapper.unmount();
    });

    // R16: `luminanceVariance` is the spread of the pixel luminance inside the
    // analysed frame (the same quantity `luminanceMean` is the mean of), so a
    // flat frame has none and a frame with a wide spread has a large one. The
    // value must also follow the frames: it is a ref, so the `details` computed
    // recomputes as new frames arrive instead of publishing a stale number.
    it('publishes a per-frame luminance variance that follows the frames', async () => {
        // Half the pixels black, half white: a flat frame has variance 0, this
        // one has the maximum spread. The closure lets the "scene" change
        // between frames the way a real camera's does.
        let spread = false;
        installMedia();
        Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
            configurable: true,
            value: vi.fn(function (this: HTMLCanvasElement) {
                if (!contexts.has(this)) {
                    contexts.set(this, {
                        drawImage: vi.fn(),
                        save: vi.fn(),
                        restore: vi.fn(),
                        translate: vi.fn(),
                        scale: vi.fn(),
                        fillRect: vi.fn(),
                        clearRect: vi.fn(),
                        getImageData: vi.fn(() => {
                            const data = new Uint8ClampedArray(160 * 90 * 4);
                            if (spread) {
                                for (let i = 0; i < data.length; i += 4) {
                                    const value = (i / 4) % 2 === 0 ? 0 : 255;
                                    data[i] = value;
                                    data[i + 1] = value;
                                    data[i + 2] = value;
                                    data[i + 3] = 255;
                                }
                            }
                            return { data };
                        }),
                    });
                }
                return contexts.get(this);
            }),
        });
        const wrapper = mountWithPlugins(WebcamTest);
        await openCamera(wrapper);
        await new Promise((r) => setTimeout(r, 300));
        await flushPromises();

        const publish = async (): Promise<number> => {
            // TestLayout publishes `details` to the results store when the
            // suggested verdict is accepted, the only path a report ever sees.
            await wrapper.findAll('button').find((b) => b.text() === 'Accept')!.trigger('click');
            await flushPromises();
            const value = getAllResults().webcam?.details?.luminanceVariance;
            expect(typeof value).toBe('number');
            return value as number;
        };

        const flat = await publish();
        expect(flat).toBe(0);

        spread = true;
        await new Promise((r) => setTimeout(r, 400));
        await flushPromises();
        const wide = await publish();
        expect(wide).toBeGreaterThan(0);
        // W5: the published value tracks the frames — it is not the stale 0 the
        // plain `let` left behind, and not a constant.
        expect(wide).not.toBe(flat);
        wrapper.unmount();
    });

    it('shows the live badge with resolution and rate', async () => {
        installMedia();
        const wrapper = mountWithPlugins(WebcamTest);
        await openCamera(wrapper);
        expect(wrapper.get('.cam__res').text()).toContain('1280×720');
        expect(wrapper.get('.cam__hud').text()).toContain('Live');
        wrapper.unmount();
    });

    it('offers the toolbar toggles and they change state', async () => {
        installMedia();
        const wrapper = mountWithPlugins(WebcamTest);
        await openCamera(wrapper);

        const mirror = wrapper.get('[data-testid="mirror-toggle"]');
        expect(mirror.attributes('aria-pressed')).toBe('false');
        await mirror.trigger('click');
        expect(wrapper.get('[data-testid="mirror-toggle"]').attributes('aria-pressed')).toBe('true');
        expect(wrapper.get('video').classes()).toContain('cam__video--mirror');

        expect(wrapper.find('.cam__grid').exists()).toBe(false);
        await wrapper.get('[data-testid="grid-toggle"]').trigger('click');
        expect(wrapper.find('.cam__grid').exists()).toBe(true);

        await wrapper.get('[data-testid="peaking-toggle"]').trigger('click');
        expect(wrapper.get('[data-testid="peaking-toggle"]').attributes('aria-pressed')).toBe('true');
        wrapper.unmount();
    });

    it('re-requests the stream when the resolution preset changes', async () => {
        const { md } = installMedia();
        const wrapper = mountWithPlugins(WebcamTest);
        await openCamera(wrapper);
        const before = md.getUserMedia.mock.calls.length;

        const options = wrapper.findAll('.kit-segmented__option');
        expect(options.length).toBe(4);
        await options[2]!.trigger('click');
        await new Promise((r) => setTimeout(r, 200));
        expect(md.getUserMedia.mock.calls.length).toBeGreaterThan(before);
        const last = md.getUserMedia.mock.calls[md.getUserMedia.mock.calls.length - 1]?.[0] as
            | { video?: { width?: { ideal?: number } } }
            | undefined;
        expect(last?.video?.width?.ideal).toBe(1920);
        wrapper.unmount();
    });

    it('captures a mirrored snapshot and offers download and discard', async () => {
        installMedia();
        const wrapper = mountWithPlugins(WebcamTest);
        await openCamera(wrapper);
        await wrapper.get('[data-testid="mirror-toggle"]').trigger('click');
        await wrapper.get('[data-testid="snapshot-button"]').trigger('click');
        await new Promise((r) => setTimeout(r, 60));

        const probe = [...contexts.entries()].reverse().find(([, c]) => c.translate.mock.calls.length > 0);
        const ctx = probe?.[1];
        expect(ctx?.save).toHaveBeenCalled();
        expect(ctx?.restore).toHaveBeenCalled();
        const saveOrder = (ctx?.save as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0] ?? 0;
        const translateOrder = (ctx?.translate as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0] ?? 0;
        const restoreOrder = (ctx?.restore as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0] ?? 0;
        expect(saveOrder).toBeLessThan(translateOrder);
        expect(restoreOrder).toBeGreaterThan(translateOrder);

        expect(wrapper.find('[data-testid="snapshot-download"]').exists()).toBe(true);
        await wrapper.get('[data-testid="snapshot-discard"]').trigger('click');
        expect(wrapper.find('[data-testid="snapshot-download"]').exists()).toBe(false);
        wrapper.unmount();
    });

    it('revokes the previous snapshot url when a new one replaces it', async () => {
        const revoke = vi.fn();
        Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: revoke });
        installMedia();
        const wrapper = mountWithPlugins(WebcamTest);
        await openCamera(wrapper);
        await wrapper.get('[data-testid="snapshot-button"]').trigger('click');
        await new Promise((r) => setTimeout(r, 40));
        await wrapper.get('[data-testid="snapshot-button"]').trigger('click');
        await new Promise((r) => setTimeout(r, 40));
        expect(revoke).toHaveBeenCalledWith('blob:snap');
        wrapper.unmount();
    });

    it('renders the denial callout with a retry action', async () => {
        installMedia({ error: Object.assign(new Error('denied'), { name: 'NotAllowedError' }) });
        const wrapper = mountWithPlugins(WebcamTest);
        await openCamera(wrapper);
        expect(wrapper.text()).toContain('Permission denied');
        expect(wrapper.find('[data-testid="retry-camera-button"]').exists()).toBe(true);
        wrapper.unmount();
    });

    it('shows the no-camera empty state when the device is missing', async () => {
        installMedia({ devices: [], error: Object.assign(new Error('x'), { name: 'NotFoundError' }) });
        const wrapper = mountWithPlugins(WebcamTest);
        await flushPromises();
        await wrapper.get('[data-testid="allow-camera-button"]').trigger('click');
        await flushPromises();
        await new Promise((r) => setTimeout(r, 60));
        expect(wrapper.text()).toContain('No camera found');
        wrapper.unmount();
    });

    it('stops tracks and cancels the frame callback on unmount', async () => {
        const { track } = installMedia();
        const cancel = vi.fn();
        Object.defineProperty(HTMLVideoElement.prototype, 'cancelVideoFrameCallback', {
            configurable: true,
            writable: true,
            value: cancel,
        });
        const wrapper = mountWithPlugins(WebcamTest);
        await openCamera(wrapper);
        wrapper.unmount();
        await flushPromises();
        expect(track.stop).toHaveBeenCalled();
        expect(cancel).toHaveBeenCalled();
    });

    it('cancels the animation-frame fallback on unmount', async () => {
        Object.defineProperty(HTMLVideoElement.prototype, 'requestVideoFrameCallback', {
            configurable: true,
            writable: true,
            value: undefined,
        });
        installMedia();
        const raf = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
        const cancel = vi.spyOn(window, 'cancelAnimationFrame');
        const wrapper = mountWithPlugins(WebcamTest);
        await openCamera(wrapper);
        wrapper.unmount();
        await flushPromises();
        expect(raf).toHaveBeenCalled();
        expect(cancel).toHaveBeenCalled();
        raf.mockRestore();
        cancel.mockRestore();
    });

    it('stops a stream acquired after unmount', async () => {
        let resolveGum: (s: unknown) => void = () => {};
        const gum = new Promise((res) => {
            resolveGum = res;
        });
        installMedia({ pending: gum });
        const wrapper = mountWithPlugins(WebcamTest);
        await new Promise((r) => setTimeout(r, 0));
        await wrapper.get('[data-testid="allow-camera-button"]').trigger('click');
        await new Promise((r) => setTimeout(r, 0));
        wrapper.unmount();
        const late = installMedia();
        resolveGum(late.stream);
        await new Promise((r) => setTimeout(r, 30));
        expect(late.track.stop).toHaveBeenCalled();
    });
});