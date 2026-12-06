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
  phone: ['display', 'touch', 'microphone', 'speakers', 'webcam', 'sensors', 'battery'],
  tablet: ['display', 'touch', 'microphone', 'speakers', 'webcam', 'sensors', 'battery'],
}

const EXTRAS: Record<DeviceProfile, string[]> = {
  desktop: ['gamepad', 'system', 'sensors'],
  phone: ['system', 'benchmark'],
  tablet: ['keyboard', 'mouse', 'gamepad', 'system', 'benchmark'],
}

describe('useModuleStates under a profile', () => {
  beforeEach(async () => {
    reset()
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

  it('nextAfter walks the phone flow and stops at the last flow test', async () => {
    useDeviceProfile().setProfile('phone')
    await nextTick()
    const { nextAfter, flow, isUsable } = useModuleStates()
    // The phone flow order is display → touch → … → battery (asserted exactly in
    // order.test.ts). Here the point is the walk: each step is the next USABLE
    // module, and the last flow test has no successor, which is what sends Pass
    // to the report. Touch is unsupported in happy-dom, so the walk skips it.
    const ids = flow.value.map((m) => m.id)
    expect(ids).toEqual([
      'display',
      'touch',
      'microphone',
      'speakers',
      'webcam',
      'sensors',
      'battery',
    ])
    for (let i = 0; i < ids.length; i += 1) {
      const after = nextAfter(ids[i]!)
      const expected = ids
        .slice(i + 1)
        .map((id) => flow.value.find((m) => m.id === id)!)
        .find((m) => isUsable(m))
      expect(after?.id, ids[i]).toBe(expected?.id)
    }
    // battery is the last phone flow test, so it advances to the report
    expect(nextAfter('battery')).toBeUndefined()
    // an extra still has no successor
    expect(nextAfter('system')).toBeUndefined()
    expect(nextAfter('benchmark')).toBeUndefined()
    // a hidden module has no successor either
    expect(nextAfter('keyboard')).toBeUndefined()
  })

  it('nextAfter is unchanged on desktop', async () => {
    useDeviceProfile().setProfile('desktop')
    await nextTick()
    const { nextAfter } = useModuleStates()
    expect(nextAfter('keyboard')?.id).toBe('mouse')
    expect(nextAfter('battery')?.id).toBe('benchmark')
    expect(nextAfter('benchmark')).toBeUndefined()
    expect(nextAfter('gamepad')).toBeUndefined()
  })

  it('counts only the active profile flow', async () => {
    useDeviceProfile().setProfile('phone')
    await nextTick()
    pass('display')
    const { counts, prog } = useModuleStates()
    await nextTick()
    expect(counts.value.total).toBe(7)
    expect(prog.value.total).toBe(7)
    expect(prog.value.done).toBe(1)
    // a desktop-only module passing does not count towards the phone check
    pass('keyboard')
    await nextTick()
    expect(counts.value.total).toBe(7)
    expect(counts.value.done).toBe(1)
  })

  it('re-filters live when the profile changes, with no reload', async () => {
    useDeviceProfile().setProfile('desktop')
    await nextTick()
    const states = useModuleStates()
    expect(states.flow.value).toHaveLength(9)
    useDeviceProfile().setProfile('phone')
    await nextTick()
    expect(states.flow.value).toHaveLength(7)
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
