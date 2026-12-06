import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { getTestModules, getTestModule, validateModuleEntries } from '@/core/registry'

describe('registry', () => {
  it('discovers the keyboard module', () => {
    const modules = getTestModules('desktop')
    expect(modules.some((m) => m.id === 'keyboard')).toBe(true)
  })

  it('sorts modules by order inside each category', () => {
    // getTestModules() is the profile order, so `order` only has to be monotonic
    // inside a category — the categories themselves follow CATEGORY_ORDER.
    const modules = getTestModules('desktop')
    const seen = new Map<string, number>()
    for (const m of modules) {
      const category = m.category ?? 'system'
      const previous = seen.get(category)
      if (previous !== undefined) expect(previous).toBeLessThanOrEqual(m.order)
      seen.set(category, m.order)
    }
  })

  it('throws on duplicate id', () => {
    const make = (id: string, dir: string) => ({
      path: `../tests/${dir}/index.ts`,
      module: {
        default: {
          id,
          order: 1,
          icon: h('span'),
          titleKey: 't',
          descriptionKey: 'd',
          component: async () => ({}),
          profiles: { desktop: 'flow' as const },
        },
      },
    })
    expect(() => validateModuleEntries([make('a', 'a'), make('a', 'a')])).toThrow(/Duplicate/)
  })

  it('getTestModule returns undefined for unknown', () => {
    expect(getTestModule('nope')).toBeUndefined()
  })

  it('throws when id does not match directory', () => {
    const make = (id: string, dir: string) => ({
      path: `../tests/${dir}/index.ts`,
      module: {
        default: {
          id,
          order: 1,
          icon: h('span'),
          titleKey: 't',
          descriptionKey: 'd',
          component: async () => ({}),
          profiles: { desktop: 'flow' as const },
        },
      },
    })
    expect(() => validateModuleEntries([make('a', 'b')])).toThrow(/does not match/)
  })
})
