import type { DeviceProfile, ModuleCategory, Placement, TestModule } from './types'

/**
 * The ONE module order. The rail groups modules by category in this sequence and
 * keeps every module's own `order` inside a group; the home grid, the header's
 * prev/next buttons and the "Test N of N" counter all read the flattened result
 * of these groups, so the four can never disagree.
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

/** M1: the placement of `module` in `profile`, or undefined when it is hidden. */
export function placementFor(module: TestModule, profile: DeviceProfile): Placement | undefined {
  return module.profiles[profile]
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

/** M1: every module shown in `profile`, flow first then extras, each by rank. */
export function orderedFor(profile: DeviceProfile, modules: readonly TestModule[]): TestModule[] {
  return modules
    .filter((m) => isVisible(m, profile))
    .sort((a, b) => rank(a, profile) - rank(b, profile))
}

/** M1: the check for `profile` — the scored, counted, prev/next sequence. */
export function flowFor(profile: DeviceProfile, modules: readonly TestModule[]): TestModule[] {
  return orderedFor(profile, modules).filter((m) => !isExtra(m, profile))
}

/** M1: the optional modules for `profile` — shown and reported, never scored. */
export function extrasFor(profile: DeviceProfile, modules: readonly TestModule[]): TestModule[] {
  return orderedFor(profile, modules).filter((m) => isExtra(m, profile))
}

export interface ModuleGroup {
  category: ModuleCategory | typeof EXTRA_GROUP
  modules: TestModule[]
}

/**
 * M1: grouped modules in shell order — category order first, rank inside a
 * group, and the extras as the last group. Empty groups are dropped, so a
 * category with nothing in it never renders an empty heading.
 */
export function groupFor(profile: DeviceProfile, modules: readonly TestModule[]): ModuleGroup[] {
  const visible = orderedFor(profile, modules)
  const groups: ModuleGroup[] = CATEGORY_ORDER.map((category) => ({
    category,
    modules: visible
      .filter((m) => moduleCategory(m) === category && !isExtra(m, profile))
      .sort((a, b) => rank(a, profile) - rank(b, profile)),
  }))
  const extras = visible.filter((m) => isExtra(m, profile))
  if (extras.length > 0) groups.push({ category: EXTRA_GROUP, modules: extras })
  return groups.filter((g) => g.modules.length > 0)
}
