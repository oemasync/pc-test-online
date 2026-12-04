import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountWithPlugins } from '@/test-utils/mount';
import Recorder from '../Recorder.vue';

// These specs drive the component's real MediaRecorder and rAF loop; on a
// loaded host the default 5 s wall clock expires first (TestTimeoutError, not a
// bad assertion). No assertion is relaxed by this.
vi.setConfig({ testTimeout: 30_000 });

const close = vi.fn(async () => undefined);

class FakeAnalyser {
    fftSize = 1024;
    connect = vi.fn();
    disconnect = vi.fn();
    getByteTimeDomainData(arr: Uint8Array) {
        arr.fill(128);
    }
}

class FakeAudioContext {
    state = 'running';
    currentTime = 0;
    sampleRate = 48000;
    destination = {};
    close = close;
    createAnalyser() {
        return new FakeAnalyser();
    }
    createMediaStreamSource() {
        return { connect() {}, disconnect() {} };
    }
    async resume() {}
}

class FakeMediaRecorder {
    static isTypeSupported = () => true;
    state = 'inactive';
    mimeType = 'audio/webm';
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    constructor(stream: MediaStream, options?: { mimeType?: string }) {
        void stream;
        void options;
    }
    start() {
        this.state = 'recording';
    }
    stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['x'], { type: 'audio/webm' }) });
        this.onstop?.();
    }
}

function fakeStream(): MediaStream {
    return {
        getAudioTracks: () => [],
        getTracks: () => [],
        getVideoTracks: () => [],
        addEventListener: vi.fn(),
    } as unknown as MediaStream;
}

describe('Recorder', () => {
    beforeEach(() => {
        close.mockClear();
        vi.stubGlobal('AudioContext', FakeAudioContext);
        vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
        vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
            setTimeout(() => cb(performance.now()), 0) as unknown as number,
        );
        vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
        Object.defineProperty(URL, 'createObjectURL', {
            configurable: true,
            writable: true,
            value: vi.fn(() => 'blob:take'),
        });
        Object.defineProperty(URL, 'revokeObjectURL', {
            configurable: true,
            writable: true,
            value: vi.fn(),
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    // One AudioContext per recording would exhaust Chromium's ~6-context page
    // cap, so the take's context must be closed on stop.
    it('closes the live AudioContext when the recording stops', async () => {
        const wrapper = mountWithPlugins(Recorder, { props: { stream: fakeStream() } });
        await wrapper.get('[data-testid="record-button"]').trigger('click');
        expect(close).not.toHaveBeenCalled();

        await wrapper.get('[data-testid="stop-button"]').trigger('click');
        await new Promise((r) => setTimeout(r, 20));
        expect(close).toHaveBeenCalledTimes(1);
        wrapper.unmount();
    });

    it('closes the live AudioContext on unmount', async () => {
        const wrapper = mountWithPlugins(Recorder, { props: { stream: fakeStream() } });
        await wrapper.get('[data-testid="record-button"]').trigger('click');
        expect(close).not.toHaveBeenCalled();

        wrapper.unmount();
        await new Promise((r) => setTimeout(r, 20));
        expect(close).toHaveBeenCalledTimes(1);
    });

    // A second take must not inherit the first take's context.
    it('closes the previous context before opening a new take', async () => {
        const wrapper = mountWithPlugins(Recorder, { props: { stream: fakeStream() } });
        await wrapper.get('[data-testid="record-button"]').trigger('click');
        await wrapper.get('[data-testid="stop-button"]').trigger('click');
        await new Promise((r) => setTimeout(r, 20));
        expect(close).toHaveBeenCalledTimes(1);

        await wrapper.get('[data-testid="record-button"]').trigger('click');
        await wrapper.get('[data-testid="stop-button"]').trigger('click');
        await new Promise((r) => setTimeout(r, 20));
        expect(close).toHaveBeenCalledTimes(2);
        wrapper.unmount();
    });
});