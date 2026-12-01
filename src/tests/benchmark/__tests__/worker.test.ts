import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runMultiThread } from '../worker';

// runMultiThread spawns one child Worker per logical core. These tests replace
// the global Worker with a fake so a child can be made to fail on demand.

class FakeChildWorker {
    static instances: FakeChildWorker[] = [];
    static failNext: string | null = null;
    onmessage: ((ev: MessageEvent) => void) | null = null;
    onerror: ((ev: ErrorEvent) => void) | null = null;
    terminated = false;

    constructor() {
        FakeChildWorker.instances.push(this);
    }

    postMessage(): void {
        // A failing child never posts cpu-result: it only fires onerror.
        if (FakeChildWorker.failNext !== null) {
            const message = FakeChildWorker.failNext;
            FakeChildWorker.failNext = null;
            setTimeout(() => this.onerror?.({ message } as ErrorEvent), 0);
            return;
        }
        setTimeout(
            () =>
                this.onmessage?.({
                    data: {
                        type: 'cpu-result',
                        result: {
                            durationMs: 10,
                            checksums: { intHash: 1, primeSieve: 2, matrix: 3 },
                        },
                    },
                } as MessageEvent),
            0
        );
    }

    terminate(): void {
        this.terminated = true;
    }
}

beforeEach(() => {
    FakeChildWorker.instances = [];
    FakeChildWorker.failNext = null;
    // @ts-expect-error test override
    globalThis.Worker = FakeChildWorker;
    // 2 cores keeps the test deterministic and fast.
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(2);
});

afterEach(() => {
    vi.restoreAllMocks();
    // @ts-expect-error cleanup
    delete globalThis.Worker;
});

describe('runMultiThread (item 2)', () => {
    it('settles with a result when every child answers', async () => {
        const out = await runMultiThread(1);
        expect(out.durationMs).toBe(10);
        expect(out.checksums).toEqual({ intHash: 1, primeSieve: 2, matrix: 3 });
        expect(FakeChildWorker.instances.every(w => w.terminated)).toBe(true);
    });

    it('rejects when a child errors, and terminates its siblings', async () => {
        FakeChildWorker.failNext = 'child failed to evaluate';
        await expect(runMultiThread(1)).rejects.toThrow(/child failed to evaluate/);
        // Every child is terminated, so no worker is left running.
        expect(FakeChildWorker.instances.every(w => w.terminated)).toBe(true);
    });

    it('does not hang when a child never answers', async () => {
        // A child that neither posts nor errors: the phase timeout must settle it.
        FakeChildWorker.failNext = null;
        const original = FakeChildWorker.prototype.postMessage;
        FakeChildWorker.prototype.postMessage = function (this: FakeChildWorker) {
            // silence: never calls onmessage or onerror
            void original;
        };
        // Short timeout so the test does not wait the production 30 s.
        await expect(runMultiThread(1, undefined, 50)).rejects.toThrow(/timed out/);
        FakeChildWorker.prototype.postMessage = original;
        expect(FakeChildWorker.instances.every(w => w.terminated)).toBe(true);
    });
});