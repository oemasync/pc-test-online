import type { DeviceProfile, ModuleCategory, TestModule } from './types'

/**
 * The ONE module order. `flowFor` is the sequence; the rail's groups are derived
 * from it, so the rail, the home grid, the header's prev/next buttons and the
 * "Test N of N" counter cannot disagree — flattening the groups and dropping the
 * extras group reproduces `flowFor` exactly, for every profile.
 *
 * A module with no `category` belongs to `system` (the historical default).
 *
 * M1: what is *in* the check is per device profile. Every module declares
 * `profiles: { desktop?, phone?, tablet? }` — a missing key means the module is
 * not shown in that profile at all — and an optional `profileOrder` overrides
 * `order` inside a profile.
 */
export const CATEGORY_ORDER: readonly ModuleCategory[] = [
  'input',
  'av',
  'display',
  'system',
  'performance',
]

/** M1: the group label the rail and the home page use for optional modules. */
export const EXTRA_GROUP = 'extras'

export function moduleCategory(module: TestModule): ModuleCategory {
  return module.category ?? 'system'
}

/** M1: is this module shown at all in this profile? */
export function isVisible(module: TestModule, profile: DeviceProfile): boolean {
  return module.profiles[profile] !== undefined
}

/** M1: is this module an optional extra (shown, never scored) in this profile? */
export function isExtra(module: TestModule, profile: DeviceProfile): boolean {
  return module.profiles[profile] === 'extra'
}

/** M1: the sort key inside a profile — the per-profile order, else `order`. */
function rank(module: TestModule, profile: DeviceProfile): number {
  return module.profileOrder?.[profile] ?? module.order
}

/** M1: every module shown in `profile`, each by rank (its `profileOrder`, else `order`). */
export function orderedFor(profile: DeviceProfile, modules: readonly TestModule[]): TestModule[] {
  return modules
    .filter((m) => isVisible(m, profile))
    .sort((a, b) => rank(a, profile) - rank(b, profile))
}

/** M1: the check for `profile` — the scored, counted, prev/next sequence. */
export function flowFor(profile: DeviceProfile, modules: readonly TestModule[]): TestModule[] {
  return orderedFor(profile, modules).filter((m) => !isExtra(m, profile))
}

/** M1: the optional modules for `profile` — shown, never scored or reported. */
export function extrasFor(profile: DeviceProfile, modules: readonly TestModule[]): TestModule[] {
  return orderedFor(profile, modules).filter((m) => isExtra(m, profile))
}

export interface ModuleGroup {
  category: ModuleCategory | typeof EXTRA_GROUP
  modules: TestModule[]
}

/**
 * M1: grouped modules in shell order. The groups follow the FLOW, not
 * `CATEGORY_ORDER`: a group is ordered by where its first module appears in
 * `flowFor(profile)`, and the modules inside it keep their flow order. That is
 * what makes the phone rail start with Display (the phone flow's first test)
 * instead of Touch, and it is why flattening these groups minus the extras group
 * equals `flowFor(profile)` for every profile — desktop included, where the flow
 * order happens to reproduce the old category order exactly.
 *
 * The extras come last, in `extrasFor` order. Empty groups are dropped, so a
 * category with nothing in it never renders an empty heading.
 */
export function groupFor(profile: DeviceProfile, modules: readonly TestModule[]): ModuleGroup[] {
  const flow = flowFor(profile, modules)
  const flowIndex = new Map(flow.map((m, i) => [m.id, i]))
  const groups: ModuleGroup[] = []
  for (const m of flow) {
    const category = moduleCategory(m)
    let group = groups.find((g) => g.category === category)
    if (!group) {
      group = { category, modules: [] }
      groups.push(group)
    }
    group.modules.push(m)
  }
  // `flowIndex` is what the sort below reads; the map exists so the order is
  // explicit rather than a second sort by rank.
  for (const g of groups) g.modules.sort((a, b) => flowIndex.get(a.id)! - flowIndex.get(b.id)!)
  const extras = extrasFor(profile, modules)
  if (extras.length > 0) groups.push({ category: EXTRA_GROUP, modules: extras })
  return groups
}
