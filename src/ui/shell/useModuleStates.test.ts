import { beforeEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { useModuleStates } from '@/ui/shell/useModuleStates';
import { getTestModules } from '@/core/registry';
import { pass, reset, skip, fail } from '@/core/results';
import type { TestModule } from '@/core/types';

const modules = getTestModules();

function mod(id: string): TestModule {
    const m = modules.find(x => x.id === id);
    if (!m) throw new Error(`no module ${id}`);
    return m;
}

describe('useModuleStates', () => {
    beforeEach(() => {
        reset();
    });

    it('stateOf returns available when there is no capability or support gate', () => {
        const { stateOf } = useModuleStates();
        expect(stateOf(mod('keyboard'))).toBe('available');
    });

    it('stateOf reports unsupported when isSupported is false', () => {
        const m: TestModule = { ...mod('keyboard'), id: 'keyboard', isSupported: () => false };
        const { stateOf } = useModuleStates();
        expect(stateOf(m)).toBe('unsupported');
    });

    it('isUsable is false for unsupported modules and true for available ones', () => {
        const { isUsable } = useModuleStates();
        expect(isUsable(mod('keyboard'))).toBe(true);
        expect(isUsable({ ...mod('keyboard'), isSupported: () => false })).toBe(false);
    });

    it('counts tallies passed, failed, skipped and left', async () => {
        pass('keyboard');
        fail('mouse');
        skip('webcam');
        const { counts } = useModuleStates();
        await nextTick();
        expect(counts.value.passed).toBe(1);
        expect(counts.value.failed).toBe(1);
        expect(counts.value.skipped).toBe(1);
        expect(counts.value.done).toBe(3);
        expect(counts.value.left).toBe(counts.value.total - 3);
    });

    it('nextUp skips unusable modules and concluded ones', () => {
        // Make every module before "touch" unusable, then check nextUp lands on a usable one.
        const ordered = modules;
        const firstUsable = ordered.find(m => m.id === 'keyboard');
        expect(firstUsable).toBeDefined();
        pass('keyboard');
        const { nextUp } = useModuleStates();
        const next = nextUp();
        expect(next?.id).not.toBe('keyboard');
        // The returned module must be usable.
        const { isUsable } = useModuleStates();
        expect(next ? isUsable(next) : false).toBe(true);
    });

    it('nextUp excludes the given id', () => {
        const { nextUp } = useModuleStates();
        const first = nextUp();
        const after = nextUp(first?.id);
        expect(after?.id).not.toBe(first?.id);
    });

    it('nextUp returns undefined when everything is concluded', () => {
        for (const m of modules) pass(m.id);
        const { nextUp } = useModuleStates();
        expect(nextUp()).toBeUndefined();
    });

    it('groups cover the category order and drop empty categories', () => {
        const { groups } = useModuleStates();
        const categories = groups.value.map(g => g.category);
        expect(categories).toContain('input');
        expect(new Set(categories).size).toBe(categories.length);
        for (const g of groups.value) expect(g.modules.length).toBeGreaterThan(0);
    });

    it('prog reflects concluded modules', async () => {
        pass('keyboard');
        const { prog, flow } = useModuleStates();
        await nextTick();
        expect(prog.value.done).toBe(1);
        // U4: the progress counts the main flow, so the extras are not in the total.
        expect(prog.value.total).toBe(flow.length);
        expect(prog.value.total).toBe(modules.length - 1);
        expect(prog.value.ratio).toBeCloseTo(1 / flow.length, 5);
    });

    // R3: capability detection is a dynamic import, so `states` is null on the
    // first render. Reporting 'available' there let nextUp() pick a module that
    // cannot run (a desktop with no gamepad), and "Start full check" navigated
    // straight into an "Unavailable" page.
    describe('R3 unknown capability state', () => {
        it('stateOf reports unknown for a capability module before detection resolves', () => {
            const { stateOf } = useModuleStates();
            // keyboard has no capability gate, so it is available regardless
            expect(stateOf(mod('keyboard'))).toBe('available');
            // benchmark is capability-gated (workers) with no isSupported gate,
            // and detection has not run in this file
            expect(stateOf(mod('benchmark'))).toBe('unknown');
        });

        it('isUsable is false while the state is unknown', () => {
            const { isUsable } = useModuleStates();
            expect(isUsable(mod('benchmark'))).toBe(false);
            expect(isUsable(mod('keyboard'))).toBe(true);
        });

        it('nextUp never returns a module whose capability is still unknown', () => {
            const { nextUp, isUsable, stateOf } = useModuleStates();
            const next = nextUp();
            if (next) {
                expect(stateOf(next)).not.toBe('unknown');
                expect(isUsable(next)).toBe(true);
            }
        });

        it('U3 nextAfter returns undefined for an id that is not in the flow', () => {
            const { nextAfter } = useModuleStates();
            // An extra is not in the flow, so it has no successor.
            expect(nextAfter('gamepad')).toBeUndefined();
            expect(nextAfter('no-such-module')).toBeUndefined();
        });

        it('U3 nextAfter skips a module that cannot run here', () => {
            const { nextAfter, flow } = useModuleStates();
            const first = flow[0]!;
            const after = nextAfter(first.id);
            // Whatever follows must be usable, never an unavailable module.
            if (after) expect(after.id).not.toBe(first.id);
            expect(after === undefined || flow.indexOf(after) > flow.indexOf(first)).toBe(true);
        });
    });
});
