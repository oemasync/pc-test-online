import { computed } from 'vue'
import { getTestModules } from '@/core/registry'
import { getStatus, progress } from '@/core/results'
import type { CapabilityState, TestModule, TestStatus } from '@/core/types'
import { useCapabilities } from './useCapabilities'

export type ModuleCategory = NonNullable<TestModule['category']>

export const CATEGORY_ORDER: readonly ModuleCategory[] = ['input', 'av', 'display', 'system', 'performance']

const USABLE: readonly CapabilityState[] = ['available', 'needs-permission', 'not-detected']

/** Shared module-state helpers for the shell (rail, home, test page, report). */
export function useModuleStates() {
  const caps = useCapabilities()
  const modules = getTestModules()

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

  const groups = computed(() =>
    CATEGORY_ORDER.map((category) => ({
      category,
      labelKey: `categories.${category}`,
      modules: modules.filter((m) => (m.category ?? 'system') === category),
    })).filter((g) => g.modules.length > 0),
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

  return { caps, modules, stateOf, isUsable, statusOf, groups, counts, prog, nextUp }
}
