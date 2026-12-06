import type { DeviceProfile, TestModule } from './types'
import { moduleIdFromPath } from './paths'
import { orderedFor } from './order'

type ModuleEntry = { default: TestModule }

/**
 * Registry order used when two modules share an `order` inside a category. The
 * shell-facing sequence (rail, home grid, prev/next, "Test N of N") is defined in
 * `./order`; this only breaks ties so the sort is deterministic.
 */
const modules = import.meta.glob<ModuleEntry>('../tests/*/index.ts', { eager: true })

export interface ModuleEntryRecord {
  path: string
  module: ModuleEntry
}

export function validateModuleEntries(entries: ModuleEntryRecord[]): TestModule[] {
  const seen = new Map<string, string>()
  const list: TestModule[] = []
  for (const { path, module: mod } of entries) {
    const dir = moduleIdFromPath(path)
    const entry = mod.default
    if (seen.has(entry.id)) {
      throw new Error(`Duplicate test module id: ${entry.id}`)
    }
    if (entry.id !== dir) {
      throw new Error(`Test module id "${entry.id}" does not match directory "${dir}"`)
    }
    seen.set(entry.id, dir)
    list.push(entry)
  }
  return list.sort((a, b) => a.order - b.order)
}

const entries: ModuleEntryRecord[] = Object.entries(modules).map(([path, mod]) => ({
  path,
  module: mod,
}))
const validated: readonly TestModule[] = Object.freeze(validateModuleEntries(entries))

/**
 * Every module in shell order for `profile` (grouped by category, rank inside a
 * group). The single sequence behind the rail, the home grid, prev/next and
 * "Test N of N".
 */
export function getTestModules(profile: DeviceProfile): TestModule[] {
  return orderedFor(profile, validated)
}

export function getTestModule(id: string): TestModule | undefined {
  return validated.find((m) => m.id === id)
}
