import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import type { TestModule } from '@/core/types'
import { groupModules, orderedModules } from '@/core/order'
import { getTestModules } from '@/core/registry'

function mod(id: string, order: number, category?: TestModule['category']): TestModule {
  return { id, order, icon: h('span'), titleKey: `t.${id}`, descriptionKey: `d.${id}`, component: async () => ({}), category }
}

describe('module order (U4)', () => {
  it('groups by CATEGORY_ORDER and keeps `order` inside a group', () => {
    const modules = [
      mod('bench', 70, 'performance'),
      mod('sensors', 40, 'system'),
      mod('battery', 20, 'system'),
      mod('mouse', 20, 'input'),
      mod('keyboard', 10, 'input'),
      mod('display', 20, 'display'),
      mod('webcam', 20, 'av'),
    ]
    expect(orderedModules(modules).map((m) => m.id)).toEqual([
      'keyboard',
      'mouse',
      'webcam',
      'display',
      'battery',
      'sensors',
      'bench',
    ])
  })

  it('treats a module with no category as system', () => {
    const modules = [mod('sys', 30), mod('battery', 20, 'system'), mod('keyboard', 10, 'input')]
    const grouped = groupModules(modules)
    expect(grouped.map((g) => g.category)).toEqual(['input', 'system'])
    expect(grouped[1]!.modules.map((m) => m.id)).toEqual(['battery', 'sys'])
  })

  it('drops empty categories', () => {
    expect(groupModules([mod('keyboard', 10, 'input')]).map((g) => g.category)).toEqual(['input'])
  })

  it('is the sequence the registry hands the shell', () => {
    const modules = getTestModules()
    // the registry returns the grouped order: rail groups flatten to exactly this
    const flattened = groupModules(modules).flatMap((g) => g.modules)
    expect(modules.map((m) => m.id)).toEqual(flattened.map((m) => m.id))
    // and the rail's first group is Input, led by Keyboard
    expect(modules[0]!.id).toBe('keyboard')
    // prev/next therefore starts Keyboard → Gamepad → Mouse → Touch (rail order)
    expect(modules.slice(0, 4).map((m) => m.id)).toEqual(['keyboard', 'gamepad', 'mouse', 'touch'])
  })
})