import type { ModuleCategory, TestModule } from './types'

/**
 * The ONE module order. The rail groups modules by category in this sequence and
 * keeps every module's own `order` inside a group; the home grid, the header's
 * prev/next buttons and the "Test N of N" counter all read the flattened result
 * of these groups, so the four can never disagree.
 *
 * A module with no `category` belongs to `system` (the historical default).
 */
export const CATEGORY_ORDER: readonly ModuleCategory[] = [
  'input',
  'av',
  'display',
  'system',
  'performance',
]

export function moduleCategory(module: TestModule): ModuleCategory {
  return module.category ?? 'system'
}

/** Grouped modules in shell order: category order first, `order` inside a group. */
export function groupModules(modules: readonly TestModule[]): { category: ModuleCategory; modules: TestModule[] }[] {
  return CATEGORY_ORDER.map((category) => ({
    category,
    modules: modules.filter((m) => moduleCategory(m) === category).sort((a, b) => a.order - b.order),
  })).filter((group) => group.modules.length > 0)
}

/** Every module in shell order — the single sequence behind rail, grid and prev/next. */
export function orderedModules(modules: readonly TestModule[]): TestModule[] {
  return groupModules(modules).flatMap((group) => group.modules)
}