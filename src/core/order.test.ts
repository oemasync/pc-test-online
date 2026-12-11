import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import type { DeviceProfile, TestModule } from '@/core/types'
import {
  extrasFor,
  flowFor,
  groupFor,
  isExtra,
  isVisible,
  moduleCategory,
  orderedFor,
} from '@/core/order'
import { getTestModules } from '@/core/registry'

function mod(id: string, order: number, over: Partial<TestModule> = {}): TestModule {
  return {
    id,
    order,
    icon: h('span'),
    titleKey: `t.${id}`,
    descriptionKey: `d.${id}`,
    component: async () => ({}),
    profiles: { desktop: 'flow', phone: 'flow', tablet: 'flow' },
    ...over,
  }
}

describe('module order (U4)', () => {
  it('groups by flow order and keeps `order` inside a group', () => {
    const modules = [
      mod('bench', 70, { category: 'performance' }),
      mod('sensors', 40, { category: 'system' }),
      mod('battery', 30, { category: 'system' }),
      mod('mouse', 20, { category: 'input' }),
      mod('keyboard', 10, { category: 'input' }),
      mod('display', 50, { category: 'display' }),
      mod('webcam', 25, { category: 'av' }),
    ]
    // The rail is the flow, grouped: distinct ranks so the order is the flow's.
    expect(
      groupFor('desktop', modules)
        .flatMap((g) => g.modules)
        .map((m) => m.id),
    ).toEqual(['keyboard', 'mouse', 'webcam', 'battery', 'sensors', 'display', 'bench'])
    // …and the group headings follow the flow, not CATEGORY_ORDER.
    expect(groupFor('desktop', modules).map((g) => g.category)).toEqual([
      'input',
      'av',
      'system',
      'display',
      'performance',
    ])
  })

  it('treats a module with no category as system', () => {
    const modules = [
      mod('sys', 30, { category: undefined }),
      mod('battery', 20, { category: 'system' }),
      mod('keyboard', 10, { category: 'input' }),
    ]
    expect(moduleCategory(modules[0]!)).toBe('system')
    const grouped = groupFor('desktop', modules)
    expect(grouped.map((g) => g.category)).toEqual(['input', 'system'])
    expect(grouped[1]!.modules.map((m) => m.id)).toEqual(['battery', 'sys'])
  })

  it('drops empty categories', () => {
    expect(
      groupFor('desktop', [mod('keyboard', 10, { category: 'input' })]).map((g) => g.category),
    ).toEqual(['input'])
  })

  // Audit M1 r1 #1: the rail is DERIVED from the flow, so flattening its groups
  // (minus the extras group) must reproduce the flow exactly — for every
  // profile, desktop included. This is the assertion that would have caught the
  // phone rail starting with Touch while the flow started with Display.
  it('flattens to the flow for every profile', () => {
    for (const profile of ['desktop', 'phone', 'tablet'] as const) {
      const modules = getTestModules(profile)
      const flow = flowFor(profile, modules)
      const flattened = groupFor(profile, modules)
        .filter((g) => g.category !== 'extras')
        .flatMap((g) => g.modules)
      expect(
        flattened.map((m) => m.id),
        profile,
      ).toEqual(flow.map((m) => m.id))
      // and the extras group is exactly extrasFor
      const extrasGroup = groupFor(profile, modules).find((g) => g.category === 'extras')
      expect(extrasGroup?.modules.map((m) => m.id) ?? [], profile).toEqual(
        extrasFor(profile, modules).map((m) => m.id),
      )
    }
  })

  it('starts the phone and tablet rails with Display, like the flow', () => {
    for (const profile of ['phone', 'tablet'] as const) {
      const first = groupFor(profile, getTestModules(profile))[0]!
      expect(first.modules[0]!.id, profile).toBe('display')
    }
  })

  it('is the sequence the registry hands the shell', () => {
    const modules = getTestModules('desktop')
    // the registry returns the flat profile order: rail groups flatten to exactly this
    const flattened = groupFor('desktop', modules).flatMap((g) => g.modules)
    expect(modules.map((m) => m.id)).toEqual(flattened.map((m) => m.id))
    // and the rail's first group is Input, led by Keyboard
    expect(modules[0]!.id).toBe('keyboard')
    // prev/next therefore starts Keyboard → Mouse → Touch (rail order)
    expect(modules.slice(0, 3).map((m) => m.id)).toEqual(['keyboard', 'mouse', 'touch'])
  })
})

// M1: the profiles. These lists are the contract with the later lanes — a new
// module declares its placements and shows up here, nowhere else.
const FLOW: Record<DeviceProfile, string[]> = {
  desktop: [
    'keyboard',
    'mouse',
    'touch',
    'microphone',
    'speakers',
    'webcam',
    'display',
    'battery',
    'benchmark',
  ],
  // M2: phone/tablet hide webcam; camera-front, camera-back and flashlight
  // join the flow (merged with main's vibration/location/nfc modules).
  // Order is by profileOrder: display(10), touch(20), camera-front(30),
  // camera-back(35), flashlight(37), microphone(40), speakers(45),
  // sensors(50), vibration(60), location(70), nfc(80), battery(90).
  phone: [
    'display',
    'touch',
    'camera-front',
    'camera-back',
    'flashlight',
    'microphone',
    'speakers',
    'sensors',
    'vibration',
    'location',
    'nfc',
    'battery',
  ],
  tablet: [
    'display',
    'touch',
    'camera-front',
    'camera-back',
    'flashlight',
    'microphone',
    'speakers',
    'sensors',
    'vibration',
    'location',
    'nfc',
    'battery',
  ],
}

const EXTRAS: Record<DeviceProfile, string[]> = {
  desktop: ['gamepad', 'system', 'sensors'],
  phone: ['system', 'benchmark'],
  tablet: ['keyboard', 'mouse', 'gamepad', 'system', 'benchmark'],
}

const HIDDEN: Record<DeviceProfile, string[]> = {
  desktop: [],
  phone: ['keyboard', 'mouse', 'gamepad'],
  tablet: [],
}

describe('per-profile flows (M1)', () => {
  it('gives each profile exactly its own flow', () => {
    for (const profile of ['desktop', 'phone', 'tablet'] as const) {
      const flow = flowFor(profile, getTestModules(profile))
      expect(
        flow.map((m) => m.id),
        profile,
      ).toEqual(FLOW[profile])
    }
  })

  it('gives each profile exactly its own extras, in order', () => {
    for (const profile of ['desktop', 'phone', 'tablet'] as const) {
      const extras = extrasFor(profile, getTestModules(profile))
      expect(
        extras.map((m) => m.id),
        profile,
      ).toEqual(EXTRAS[profile])
    }
  })

  it('hides a module with no placement for the profile', () => {
    // the desktop list is the only one that holds every module, so it is the
    // source for a module a profile hides.
    const all = getTestModules('desktop')
    for (const profile of ['desktop', 'phone', 'tablet'] as const) {
      for (const id of HIDDEN[profile]) {
        expect(
          isVisible(
            all.find((m) => m.id === id)!,
            profile,
          ),
          id,
        ).toBe(false)
      }
    }
    const phone = getTestModules('phone')
    expect(phone.map((m) => m.id)).not.toContain('keyboard')
    expect(phone.map((m) => m.id)).not.toContain('mouse')
    expect(phone.map((m) => m.id)).not.toContain('gamepad')
    // webcam is desktop-only now; the phone shows the front/back cameras.
    expect(phone.map((m) => m.id)).not.toContain('webcam')
    // 14 modules shown on a phone: 12 in the flow and 2 extras
    expect(phone).toHaveLength(14)
  })

  it('keeps the desktop profile exactly as it was before M1', () => {
    // The extras rule used to be category-based; desktop must not move.
    expect(flowFor('desktop', getTestModules('desktop')).map((m) => m.id)).toEqual([
      'keyboard',
      'mouse',
      'touch',
      'microphone',
      'speakers',
      'webcam',
      'display',
      'battery',
      'benchmark',
    ])
  })

  it('isExtra is per profile', () => {
    const modules = getTestModules('desktop')
    const benchmark = modules.find((m) => m.id === 'benchmark')!
    expect(isExtra(benchmark, 'desktop')).toBe(false)
    expect(isExtra(benchmark, 'phone')).toBe(true)
    const keyboard = modules.find((m) => m.id === 'keyboard')!
    expect(isVisible(keyboard, 'tablet')).toBe(true)
    expect(isExtra(keyboard, 'tablet')).toBe(true)
  })

  it('honours a per-profile order override inside a flow', () => {
    const modules = [
      mod('a', 10, { profileOrder: { desktop: 30, phone: 10 } }),
      mod('b', 20, { profileOrder: { desktop: 10, phone: 20 } }),
    ]
    expect(orderedFor('desktop', modules).map((m) => m.id)).toEqual(['b', 'a'])
    expect(orderedFor('phone', modules).map((m) => m.id)).toEqual(['a', 'b'])
  })

  it('drops empty groups so no heading renders with nothing under it', () => {
    const modules = [
      mod('touch', 10, { category: 'av' }),
      mod('display', 20, { category: 'display' }),
    ]
    const grouped = groupFor('phone', modules)
    expect(grouped.map((g) => g.category)).toEqual(['av', 'display'])
    expect(grouped.every((g) => g.modules.length > 0)).toBe(true)
  })

  it('puts the extras last and only when the profile has some', () => {
    const phone = groupFor('phone', getTestModules('phone'))
    expect(phone[phone.length - 1]!.category).toBe('extras')
    expect(phone[phone.length - 1]!.modules.map((m) => m.id)).toEqual(['system', 'benchmark'])
  })

  // U4: Gamepad, System and Sensors are optional extras on desktop. They stay in
  // the rail and the home grid but are not part of the check, so prev/next,
  // "Test N of N", the progress, the score and the report totals all skip them.
  describe('extras (U4, now per profile)', () => {
    it('keeps gamepad, system and sensors out of the desktop flow', () => {
      const flow = flowFor('desktop', getTestModules('desktop'))
      for (const id of ['gamepad', 'system', 'sensors']) {
        expect(flow.map((m) => m.id)).not.toContain(id)
      }
      expect(flow).toHaveLength(9)
      expect(flow[0]!.id).toBe('keyboard')
      expect(flow[flow.length - 1]!.id).toBe('benchmark')
    })
  })
})
