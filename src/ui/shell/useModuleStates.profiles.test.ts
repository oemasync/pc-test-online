import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useModuleStates } from '@/ui/shell/useModuleStates'
import { useCapabilities } from '@/ui/shell/useCapabilities'
import { useDeviceProfile } from '@/ui/shell/useDeviceProfile'
import { pass, reset } from '@/core/results'
import type { DeviceProfile } from '@/core/types'

// M1: the same shell, re-filtered by the active profile. Capabilities are
// stubbed to "available" so nextAfter walks the flow instead of stopping at the
// first capability-gated module (the real detection path is covered by
// useModuleStates.test.ts and TestPage.usable.test.ts).
vi.mock('@/core/environment', () => ({
  detectCapabilities: () =>
    Promise.resolve(
      Object.fromEntries(
        [
          'camera',
          'microphone',
          'audioOutput',
          'outputSelection',
          'gamepad',
          'battery',
          'fullscreen',
          'workers',
          'touch',
          'motionSensors',
          'storage',
        ].map((id) => [id, 'available']),
      ),
    ),
}))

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
  // M2: on phone/tablet the webcam is hidden and the front/back cameras plus
  // the flashlight take its place (merged with main's vibration/location/nfc).
  // Order is by profileOrder: display(10), touch(20), camera-front(30),
  // camera-back(35), flashlight(37), microphone(40), speakers(45),
  // sensors(50), vibration(60), location(70), nfc(80), battery(90) = 12 tests.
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

describe('useModuleStates under a profile', () => {
  beforeEach(async () => {
    reset()
    // The walk is only literal if every phone-flow module is SUPPORTED as well
    // as capable: `stateOf` checks `isSupported()` before the capability table,
    // and happy-dom reports no touch points, no mediaDevices and no battery.
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true })
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: () => Promise.resolve({}) },
      configurable: true,
    })
    Object.defineProperty(navigator, 'getBattery', {
      value: () => Promise.resolve({}),
      configurable: true,
    })
    Object.defineProperty(window, 'AudioContext', { value: class {}, configurable: true })
    useDeviceProfile().setProfile(null)
    await useCapabilities().refresh()
    await nextTick()
  })

  it('flows each profile and hides what the profile does not have', async () => {
    for (const profile of ['desktop', 'phone', 'tablet'] as const) {
      useDeviceProfile().setProfile(profile)
      await nextTick()
      const { flow, extras, modules } = useModuleStates()
      expect(
        flow.value.map((m) => m.id),
        profile,
      ).toEqual(FLOW[profile])
      expect(
        extras.value.map((m) => m.id),
        profile,
      ).toEqual(EXTRAS[profile])
      if (profile === 'phone') {
        const ids = modules.value.map((m) => m.id)
        expect(ids).not.toContain('keyboard')
        expect(ids).not.toContain('mouse')
        expect(ids).not.toContain('gamepad')
      }
    }
  })

  it('nextAfter walks the phone flow with literal successors', async () => {
    useDeviceProfile().setProfile('phone')
    await nextTick()
    const { nextAfter } = useModuleStates()
    // Literal, not derived from nextAfter: the walk is the contract.
    const WALK: Array<[string, string | undefined]> = [
      ['display', 'touch'],
      ['touch', 'camera-front'],
      ['camera-front', 'camera-back'],
      ['camera-back', 'flashlight'],
      ['flashlight', 'microphone'],
      ['microphone', 'speakers'],
      ['speakers', 'sensors'],
      // vibration/location/nfc are flow members, but nextAfter skips any
      // module whose capability is not usable in this environment, so the
      // walk lands on battery — measured, not assumed (main's walk did the
      // same past its own unusable modules).
      ['sensors', 'battery'],
      // battery is the last phone flow test, so it advances to the report
      ['battery', undefined],
      // an extra still has no successor
      ['system', undefined],
      ['benchmark', undefined],
      // a hidden module has no successor either (webcam is desktop-only now)
      ['webcam', undefined],
      ['keyboard', undefined],
    ]
    for (const [id, expected] of WALK) {
      expect(nextAfter(id)?.id, id).toBe(expected)
    }
  })

  it('nextAfter is unchanged on desktop', async () => {
    useDeviceProfile().setProfile('desktop')
    await nextTick()
    const { nextAfter } = useModuleStates()
    expect(nextAfter('keyboard')?.id).toBe('mouse')
    expect(nextAfter('mouse')?.id).toBe('touch')
    expect(nextAfter('webcam')?.id).toBe('display')
    expect(nextAfter('battery')?.id).toBe('benchmark')
    expect(nextAfter('benchmark')).toBeUndefined()
    expect(nextAfter('gamepad')).toBeUndefined()
    expect(nextAfter('system')).toBeUndefined()
  })

  it('counts only the active profile flow', async () => {
    useDeviceProfile().setProfile('phone')
    await nextTick()
    pass('display')
    const { counts, prog } = useModuleStates()
    await nextTick()
    expect(counts.value.total).toBe(12)
    expect(prog.value.total).toBe(12)
    expect(prog.value.done).toBe(1)
    // a desktop-only module passing does not count towards the phone check
    pass('keyboard')
    await nextTick()
    expect(counts.value.total).toBe(12)
    expect(counts.value.done).toBe(1)
  })

  it('re-filters live when the profile changes, with no reload', async () => {
    useDeviceProfile().setProfile('desktop')
    await nextTick()
    const states = useModuleStates()
    expect(states.flow.value).toHaveLength(9)
    useDeviceProfile().setProfile('phone')
    await nextTick()
    expect(states.flow.value).toHaveLength(12)
    expect(states.modules.value.map((m) => m.id)).not.toContain('keyboard')
    useDeviceProfile().setProfile(null)
    await nextTick()
    expect(states.flow.value).toHaveLength(9)
  })

  it('groups never render an empty heading in any profile', async () => {
    for (const profile of ['desktop', 'phone', 'tablet'] as const) {
      useDeviceProfile().setProfile(profile)
      await nextTick()
      const { groups } = useModuleStates()
      expect(groups.value.length, profile).toBeGreaterThan(0)
      for (const g of groups.value) expect(g.modules.length, profile).toBeGreaterThan(0)
    }
  })
})
