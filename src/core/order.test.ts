import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import type { TestModule } from '@/core/types'
import { flowModules, groupModules, isExtra, orderedModules } from '@/core/order'
import { getTestModules } from '@/core/registry'

function mod(id: string, order: number, category?: TestModule['category']): TestModule {
  return {
    id,
    order,
    icon: h('span'),
    titleKey: `t.${id}`,
    descriptionKey: `d.${id}`,
    component: async () => ({}),
    category,
  }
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
    // prev/next therefore starts Keyboard → Mouse → Touch (rail order); U4 moved
    // Gamepad out of the input group into the extras, which come last.
    expect(modules.slice(0, 3).map((m) => m.id)).toEqual(['keyboard', 'mouse', 'touch'])
  })

  // U4: Gamepad is an optional extra. It stays in the rail and the home grid but
  // is not part of the flow, so prev/next, "Test N of N", the progress, the score
  // and the report totals all skip it.
  describe('extras (U4)', () => {
    it('puts gamepad, system and sensors in the extras category, last in the rail', () => {
      const modules = getTestModules()
      const grouped = groupModules(modules)
      expect(grouped[grouped.length - 1]!.category).toBe('extras')
      // `order` decides inside the group: gamepad 20, system 30, sensors 40.
      expect(grouped[grouped.length - 1]!.modules.map((m) => m.id)).toEqual([
        'gamepad',
        'system',
        'sensors',
      ])
      for (const id of ['gamepad', 'system', 'sensors']) {
        expect(isExtra(modules.find((m) => m.id === id)!)).toBe(true)
      }
      expect(isExtra(modules.find((m) => m.id === 'keyboard')!)).toBe(false)
    })

    it('flowModules drops the extras and keeps the rest in rail order', () => {
      const flow = flowModules(getTestModules())
      expect(flow.map((m) => m.id)).not.toContain('gamepad')
      expect(flow.map((m) => m.id)).not.toContain('system')
      expect(flow.map((m) => m.id)).not.toContain('sensors')
      // 12 modules, 3 of them extras: the flow is 9
      expect(flow).toHaveLength(9)
      // the flow is the rail order with the extras removed
      const rail = groupModules(getTestModules()).flatMap((g) => g.modules)
      expect(flow.map((m) => m.id)).toEqual(rail.filter((m) => !isExtra(m)).map((m) => m.id))
      // keyboard is still first, benchmark still last
      expect(flow[0]!.id).toBe('keyboard')
      expect(flow[flow.length - 1]!.id).toBe('benchmark')
    })
  })
})
