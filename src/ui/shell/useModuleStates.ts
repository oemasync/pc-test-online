import { computed } from 'vue'
import { getTestModules } from '@/core/registry'
import { getStatus, isLive, markStarted, progress } from '@/core/results'
import type { CapabilityState, ModuleCategory, TestModule, TestStatus } from '@/core/types'
import { useCapabilities } from './useCapabilities'
import { CATEGORY_ORDER, groupModules, orderedModules } from '@/core/order'

export type { ModuleCategory } from '@/core/types'
export { CATEGORY_ORDER } from '@/core/order'

const USABLE: readonly CapabilityState[] = ['available', 'needs-permission', 'not-detected']

/** Shared module-state helpers for the shell (rail, home, test page, report). */
export function useModuleStates() {
  const caps = useCapabilities()
  const modules = orderedModules(getTestModules())

  function stateOf(m: TestModule): CapabilityState {
    if (m.isSupported && !m.isSupported()) return 'unsupported'
    if (!m.capability) return 'available'
    const states = caps.states.value
    return (states && states[m.capability]) || 'available'
  }

  function isUsable(m: TestModule): boolean {
    return USABLE.includes(stateOf(m))
  }

  function statusOf(id: string): TestStatus {
    return getStatus(id)
  }

  /** True only while the module itself reports live data. */
  function liveOf(id: string): boolean {
    return isLive(id)
  }

  /** The tester interacted with the module (or it reported activity). */
  function started(id: string): void {
    markStarted(id)
  }

  const groups = computed(() =>
    groupModules(modules).map((group) => ({
      category: group.category,
      labelKey: `categories.${group.category}`,
      modules: group.modules,
    })),
  )

  const counts = computed(() => {
    let passed = 0
    let failed = 0
    let skipped = 0
    for (const m of modules) {
      const s = getStatus(m.id)
      if (s === 'passed') passed += 1
      else if (s === 'failed') failed += 1
      else if (s === 'skipped') skipped += 1
    }
    const done = passed + failed + skipped
    return { passed, failed, skipped, done, left: modules.length - done, total: modules.length }
  })

  const prog = computed(() => progress(modules.map((m) => m.id)))

  /** First usable module that has not been concluded yet (for Start/Continue and guided mode). */
  function nextUp(excludeId?: string): TestModule | undefined {
    return modules.find((m) => {
      if (m.id === excludeId) return false
      const s = getStatus(m.id)
      return s !== 'passed' && s !== 'failed' && s !== 'skipped' && isUsable(m)
    })
  }

  return { caps, modules, stateOf, isUsable, statusOf, liveOf, started, groups, counts, prog, nextUp }
}
