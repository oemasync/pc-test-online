import { computed } from 'vue';
import { getTestModules } from '@/core/registry';
import { getStatus, progress } from '@/core/results';
import type { CapabilityState, TestModule, TestStatus } from '@/core/types';
import { useCapabilities } from './useCapabilities';
import { groupModules, orderedModules } from '@/core/order';

const USABLE: readonly CapabilityState[] = ['available', 'needs-permission', 'not-detected'];

/** Shared module-state helpers for the shell (rail, home, test page, report). */
export function useModuleStates() {
    const caps = useCapabilities();
    const modules = orderedModules(getTestModules());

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

    const counts = computed(() => {
        let passed = 0;
        let failed = 0;
        let skipped = 0;
        for (const m of modules) {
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
            left: modules.length - done,
            total: modules.length,
        };
    });

    const prog = computed(() => progress(modules.map(m => m.id)));

    /** First usable module that has not been concluded yet (for Start/Continue and guided mode).
     *  R3: a module whose capability has not been measured yet is not usable, so it is skipped. */
    function nextUp(excludeId?: string): TestModule | undefined {
        return modules.find(m => {
            if (m.id === excludeId) return false;
            const s = getStatus(m.id);
            return s !== 'passed' && s !== 'failed' && s !== 'skipped' && isUsable(m);
        });
    }

    return { caps, modules, stateOf, isUsable, statusOf, groups, counts, prog, nextUp };
}
