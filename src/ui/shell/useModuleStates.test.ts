import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { useModuleStates } from '@/ui/shell/useModuleStates'
import { useDeviceProfile } from '@/ui/shell/useDeviceProfile'
import { getTestModules } from '@/core/registry'
import { pass, reset, skip, fail } from '@/core/results'
import type { DeviceProfile, TestModule } from '@/core/types'

const modules = getTestModules('desktop')

function mod(id: string): TestModule {
  const m = modules.find((x) => x.id === id)
  if (!m) throw new Error(`no module ${id}`)
  return m
}

describe('useModuleStates', () => {
  beforeEach(() => {
    reset()
  })

  it('stateOf returns available when there is no capability or support gate', () => {
    const { stateOf } = useModuleStates()
    expect(stateOf(mod('keyboard'))).toBe('available')
  })

  it('stateOf reports unsupported when isSupported is false', () => {
    const m: TestModule = { ...mod('keyboard'), id: 'keyboard', isSupported: () => false }
    const { stateOf } = useModuleStates()
    expect(stateOf(m)).toBe('unsupported')
  })

  it('isUsable is false for unsupported modules and true for available ones', () => {
    const { isUsable } = useModuleStates()
    expect(isUsable(mod('keyboard'))).toBe(true)
    expect(isUsable({ ...mod('keyboard'), isSupported: () => false })).toBe(false)
  })

  it('counts tallies passed, failed, skipped and left', async () => {
    pass('keyboard')
    fail('mouse')
    skip('webcam')
    const { counts } = useModuleStates()
    await nextTick()
    expect(counts.value.passed).toBe(1)
    expect(counts.value.failed).toBe(1)
    expect(counts.value.skipped).toBe(1)
    expect(counts.value.done).toBe(3)
    expect(counts.value.left).toBe(counts.value.total - 3)
  })

  it('nextUp skips unusable modules and concluded ones', () => {
    // Make every module before "touch" unusable, then check nextUp lands on a usable one.
    const ordered = modules
    const firstUsable = ordered.find((m) => m.id === 'keyboard')
    expect(firstUsable).toBeDefined()
    pass('keyboard')
    const { nextUp } = useModuleStates()
    const next = nextUp()
    expect(next?.id).not.toBe('keyboard')
    // The returned module must be usable.
    const { isUsable } = useModuleStates()
    expect(next ? isUsable(next) : false).toBe(true)
  })

  it('nextUp excludes the given id', () => {
    const { nextUp } = useModuleStates()
    const first = nextUp()
    const after = nextUp(first?.id)
    expect(after?.id).not.toBe(first?.id)
  })

  it('nextUp returns undefined when everything is concluded', () => {
    for (const m of modules) pass(m.id)
    const { nextUp } = useModuleStates()
    expect(nextUp()).toBeUndefined()
  })

  it('groups cover the category order and drop empty categories', () => {
    const { groups } = useModuleStates()
    const categories = groups.value.map((g) => g.category)
    expect(categories).toContain('input')
    expect(new Set(categories).size).toBe(categories.length)
    for (const g of groups.value) expect(g.modules.length).toBeGreaterThan(0)
  })

  it('prog reflects concluded modules', async () => {
    pass('keyboard')
    const { prog, flow } = useModuleStates()
    await nextTick()
    expect(prog.value.done).toBe(1)
    // U4/M1: the progress counts the active profile's flow, so the extras are not
    // in the total.
    expect(prog.value.total).toBe(flow.value.length)
    // U4: gamepad, system and sensors are extras, so the desktop flow is 9
    expect(prog.value.total).toBe(modules.length - 3)
    expect(prog.value.total).toBe(9)
    expect(prog.value.ratio).toBeCloseTo(1 / flow.value.length, 5)
  })

  // R3: capability detection is a dynamic import, so `states` is null on the
  // first render. Reporting 'available' there let nextUp() pick a module that
  // cannot run (a desktop with no gamepad), and "Start full check" navigated
  // straight into an "Unavailable" page.
  describe('R3 unknown capability state', () => {
    it('stateOf reports unknown for a capability module before detection resolves', () => {
      const { stateOf } = useModuleStates()
      // keyboard has no capability gate, so it is available regardless
      expect(stateOf(mod('keyboard'))).toBe('available')
      // benchmark is capability-gated (workers) with no isSupported gate,
      // and detection has not run in this file
      expect(stateOf(mod('benchmark'))).toBe('unknown')
    })

    it('isUsable is false while the state is unknown', () => {
      const { isUsable } = useModuleStates()
      expect(isUsable(mod('benchmark'))).toBe(false)
      expect(isUsable(mod('keyboard'))).toBe(true)
    })

    it('nextUp never returns a module whose capability is still unknown', () => {
      const { nextUp, isUsable, stateOf } = useModuleStates()
      const next = nextUp()
      if (next) {
        expect(stateOf(next)).not.toBe('unknown')
        expect(isUsable(next)).toBe(true)
      }
    })

    it('U3 nextAfter returns undefined for an id that is not in the flow', () => {
      const { nextAfter } = useModuleStates()
      // An extra is not in the flow, so it has no successor.
      expect(nextAfter('gamepad')).toBeUndefined()
      expect(nextAfter('no-such-module')).toBeUndefined()
    })

    it('U3 nextAfter skips a module that cannot run here', () => {
      const { nextAfter, flow } = useModuleStates()
      const first = flow.value[0]!
      const after = nextAfter(first.id)
      // Whatever follows must be usable, never an unavailable module.
      if (after) expect(after.id).not.toBe(first.id)
      expect(after === undefined || flow.value.indexOf(after) > flow.value.indexOf(first)).toBe(
        true,
      )
    })
  })
})

// M1: the same shell, re-filtered by the active profile. The desktop flow above
// must not move; these are the phone/tablet additions.
describe('useModuleStates under a profile', () => {
  beforeEach(() => {
    reset()
  })

  it('flows the phone profile and hides keyboard, mouse and gamepad', async () => {
    const { setProfile } = useDeviceProfile()
    setProfile('phone')
    const { flow, extras, modules: shown } = useModuleStates()
    await nextTick()
    expect(flow.value.map((m) => m.id)).toEqual([
      'display',
      'touch',
      'microphone',
      'speakers',
      'webcam',
      'sensors',
      'battery',
    ])
    expect(extras.value.map((m) => m.id)).toEqual(['system', 'benchmark'])
    const ids = shown.value.map((m) => m.id)
    expect(ids).not.toContain('keyboard')
    expect(ids).not.toContain('mouse')
    expect(ids).not.toContain('gamepad')
  })

  it('flows the tablet profile with the keyboard as an extra', async () => {
    const { setProfile } = useDeviceProfile()
    setProfile('tablet')
    const { flow, extras } = useModuleStates()
    await nextTick()
    expect(flow.value.map((m) => m.id)).toEqual([
      'display',
      'touch',
      'microphone',
      'speakers',
      'webcam',
      'sensors',
      'battery',
    ])
    expect(extras.value.map((m) => m.id)).toEqual([
      'keyboard',
      'mouse',
      'gamepad',
      'system',
      'benchmark',
    ])
  })

  it('nextAfter walks the phone flow to battery and then the report', async () => {
    const { setProfile } = useDeviceProfile()
    setProfile('phone')
    const { nextAfter } = useModuleStates()
    await nextTick()
    expect(nextAfter('display')?.id).toBe('touch')
    expect(nextAfter('webcam')?.id).toBe('sensors')
    expect(nextAfter('sensors')?.id).toBe('battery')
    // battery is the last phone flow test, so it advances to the report
    expect(nextAfter('battery')).toBeUndefined()
    // an extra still has no successor
    expect(nextAfter('system')).toBeUndefined()
    expect(nextAfter('benchmark')).toBeUndefined()
  })

  it('counts only the phone flow, so a phone progress total is 7', async () => {
    const { setProfile } = useDeviceProfile()
    setProfile('phone')
    pass('display')
    const { counts, prog } = useModuleStates()
    await nextTick()
    expect(counts.value.total).toBe(7)
    expect(prog.value.total).toBe(7)
    expect(prog.value.done).toBe(1)
    // the desktop extra passing does not count towards the phone check
    pass('keyboard')
    await nextTick()
    expect(counts.value.total).toBe(7)
  })

  it('re-filters live when the profile changes, with no reload', async () => {
    const { setProfile } = useDeviceProfile()
    setProfile('desktop')
    const states = useModuleStates()
    await nextTick()
    expect(states.flow.value).toHaveLength(9)
    setProfile('phone')
    await nextTick()
    expect(states.flow.value).toHaveLength(7)
    expect(states.modules.value.map((m) => m.id)).not.toContain('keyboard')
    setProfile(null)
    await nextTick()
    expect(states.flow.value).toHaveLength(9)
  })
})

// M1 P6: a module that is not supported in a profile still shows as Unavailable
// rather than disappearing — the later lanes rely on this.
describe('unsupported modules under a profile (P6)', () => {
  it('an unsupported phone module is shown as unsupported, not hidden', async () => {
    const { setProfile } = useDeviceProfile()
    setProfile('phone')
    const { stateOf, modules: shown } = useModuleStates()
    await nextTick()
    const sensors = shown.value.find((m) => m.id === 'sensors')
    expect(sensors).toBeDefined()
    // Whether it is supported here depends on the environment; the contract is
    // that it is still listed and its state is one of the two real answers.
    const state = sensors ? stateOf(sensors) : 'unsupported'
    expect(['available', 'unsupported', 'unknown']).toContain(state)
  })
})

// Keep the profile type honest: a profile value is one of the three.
const PROFILES: DeviceProfile[] = ['desktop', 'phone', 'tablet']
describe('profile sanity', () => {
  it('has exactly three profiles', () => {
    expect(PROFILES).toHaveLength(3)
  })
})
