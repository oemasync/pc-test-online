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
  // U4: extras sit last and are excluded from the flow.
  'extras',
]

/** U4: the optional extras. They are never part of the main flow, the progress
 *  count, the health score or the report totals — only the rail and the home
 *  grid show them, under their own "Extras (optional)" heading. */
export const EXTRA_CATEGORIES: readonly ModuleCategory[] = ['extras']

export function isExtra(module: TestModule): boolean {
  return EXTRA_CATEGORIES.includes(moduleCategory(module))
}

/** The main flow: every module except the optional extras, in shell order. */
export function flowModules(modules: readonly TestModule[]): TestModule[] {
  return orderedModules(modules).filter((m) => !isExtra(m))
}

export function moduleCategory(module: TestModule): ModuleCategory {
  return module.category ?? 'system'
}

/** Grouped modules in shell order: category order first, `order` inside a group. */
export function groupModules(
  modules: readonly TestModule[],
): { category: ModuleCategory; modules: TestModule[] }[] {
  return CATEGORY_ORDER.map((category) => ({
    category,
    modules: modules
      .filter((m) => moduleCategory(m) === category)
      .sort((a, b) => a.order - b.order),
  })).filter((group) => group.modules.length > 0)
}

/** Every module in shell order — the single sequence behind rail, grid and prev/next. */
export function orderedModules(modules: readonly TestModule[]): TestModule[] {
  return groupModules(modules).flatMap((group) => group.modules)
}
