import { computed } from 'vue';
import { getTestModules } from '@/core/registry';
import { getStatus, progress } from '@/core/results';
import type { CapabilityState, TestModule, TestStatus } from '@/core/types';
import { useCapabilities } from './useCapabilities';
import { flowModules, groupModules, orderedModules } from '@/core/order';

const USABLE: readonly CapabilityState[] = ['available', 'needs-permission', 'not-detected'];

/** Shared module-state helpers for the shell (rail, home, test page, report). */
export function useModuleStates() {
    const caps = useCapabilities();
    const modules = orderedModules(getTestModules());
    // U4: the main flow is everything except the optional extras.
    const flow = flowModules(modules);

    /** R3: capability detection is a dynamic import, so `states` is null until it
     *  resolves. Reporting 'available' in that window sent "Start full check" into
     *  modules that cannot run here (no gamepad, no camera…). 'unknown' is the
     *  honest state, and `nextUp()` refuses to pick a module still in it. */
    function stateOf(m: TestModule): CapabilityState {
        if (m.isSupported && !m.isSupported()) return 'unsupported';
        if (!m.capability) return 'available';
        const states = caps.states.value;
        if (!states) return 'unknown';
        return states[m.capability] ?? 'unknown';
    }

    function isUsable(m: TestModule): boolean {
        return USABLE.includes(stateOf(m));
    }

    function statusOf(id: string): TestStatus {
        return getStatus(id);
    }

    const groups = computed(() =>
        groupModules(modules).map(group => ({
            category: group.category,
            labelKey: `categories.${group.category}`,
            modules: group.modules,
        }))
    );

    // U4: the counts (and so the progress, the score and the report totals)
    // cover the main flow only — an optional extra never moves them.
    const counts = computed(() => {
        let passed = 0;
        let failed = 0;
        let skipped = 0;
        for (const m of flow) {
            const s = getStatus(m.id);
            if (s === 'passed') passed += 1;
            else if (s === 'failed') failed += 1;
            else if (s === 'skipped') skipped += 1;
        }
        const done = passed + failed + skipped;
        return {
            passed,
            failed,
            skipped,
            done,
            left: flow.length - done,
            total: flow.length,
        };
    });

    // U4: the progress (n of N) counts the main flow only, never the extras.
    const prog = computed(() => progress(flow.map(m => m.id)));

    /** First usable module that has not been concluded yet (for Start/Continue and guided mode).
     *  R3: a module whose capability has not been measured yet is not usable, so it is skipped. */
    function nextUp(excludeId?: string): TestModule | undefined {
        // U4: an extra is never the next step of the flow.
        return flow.find(m => {
            if (m.id === excludeId) return false;
            const s = getStatus(m.id);
            return s !== 'passed' && s !== 'failed' && s !== 'skipped' && isUsable(m);
        });
    }

    /** U3: the module that follows `id` in flow order — the step Pass advances to.
     *  A module that cannot run here is skipped, and the last module in the flow
     *  has no successor, which is what sends Pass to the report. */
    function nextAfter(id: string): TestModule | undefined {
        const i = flow.findIndex(m => m.id === id);
        if (i < 0) return undefined;
        return flow.slice(i + 1).find(m => isUsable(m));
    }

    return { caps, modules, flow, stateOf, isUsable, statusOf, groups, counts, prog, nextUp, nextAfter };
}
