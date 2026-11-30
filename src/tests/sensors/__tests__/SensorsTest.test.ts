import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import { reset, getResult } from '@/core/results'
import SensorsTest from '../SensorsTest.vue'

describe('SensorsTest', () => {
  beforeEach(() => {
    reset()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('shows the no-sensors empty state in an environment without sensors', async () => {
    vi.useFakeTimers()
    const wrapper = mountWithPlugins(SensorsTest)
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="no-sensors"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('No motion sensors detected')
  })

  it('offers a Skip action inside the no-sensors empty state', async () => {
    vi.useFakeTimers()
    const wrapper = mountWithPlugins(SensorsTest)
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()
    const skip = wrapper.find('[data-testid="no-sensors"] [data-testid="no-sensors-skip"]')
    expect(skip.exists()).toBe(true)
    expect(skip.text()).toContain('Skip this test')
    await skip.trigger('click')
    expect(getResult('sensors')?.status).toBe('skipped')
  })

  it('offers no suggestion when no motion sensors exist at all', async () => {
    vi.useFakeTimers()
    const wrapper = mountWithPlugins(SensorsTest)
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()
    // A desktop with no motion sensors is not a failing device.
    expect(getResult('sensors')?.suggestion).toBeUndefined()
    expect(wrapper.text()).not.toContain('No motion sensor reported readings')
  })

  it('omits the unit from metrics whose value is null', async () => {
    vi.useFakeTimers()
    const wrapper = mountWithPlugins(SensorsTest)
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()
    const stored = getResult('sensors')?.metrics ?? []
    for (const key of ['sampleRateHz', 'gravityMagnitude']) {
      const m = stored.find((x) => x.key === key)
      expect(m?.value).toBeNull()
      expect(m?.unit).toBeUndefined()
    }
    void wrapper
  })

  it('publishes metrics through the metrics prop', async () => {
    vi.useFakeTimers()
    const wrapper = mountWithPlugins(SensorsTest)
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()
    const stored = getResult('sensors')?.metrics ?? []
    const keys = stored.map((m) => m.key)
    expect(keys).toContain('orientation')
    expect(keys).toContain('motion')
    expect(keys).toContain('sampleRateHz')
    expect(keys).toContain('gravityMagnitude')
    expect(keys).toContain('vibration')
    expect(keys).toContain('screenOrientation')
    for (const m of stored) {
      expect(m.labelKey).toBe(`tests.sensors.metrics.${m.key}`)
    }
  })

  it('activates and suggests a pass when motion readings arrive', async () => {
    // Fake timers from the start: the composable's availability tick (200 ms)
    // ages a reading out after windowMs = 1000 ms of wall clock, so a real
    // sleep is a race under host load. Driving the clock forward makes the
    // assertion deterministic.
    vi.useFakeTimers()
    const wrapper = mountWithPlugins(SensorsTest)

    // happy-dom aliases DeviceMotionEvent/DeviceOrientationEvent to Event and
    // drops the init dict, so attach the payload as own properties (real
    // browsers populate the accessors; the composable reads both shapes).
    for (let i = 0; i < 20; i += 1) {
      const m = new Event('devicemotion') as unknown as Record<string, unknown>
      m.accelerationIncludingGravity = { x: 0, y: 0, z: 9.8 }
      m.interval = 16
      window.dispatchEvent(m as unknown as Event)
      const o = new Event('deviceorientation') as unknown as Record<string, unknown>
      o.alpha = 12
      o.beta = 4
      o.gamma = -3
      window.dispatchEvent(o as unknown as Event)
    }
    vi.advanceTimersByTime(200)
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="no-sensors"]').exists()).toBe(false)
    const suggestion = getResult('sensors')?.suggestion
    expect(suggestion?.verdict).toBe('pass')
    expect(suggestion?.reasonKey).toBe('tests.sensors.suggestMotionOk')
  })

  it('removes listeners, clears timers and stops sensors on unmount', () => {
    const stopSpy = vi.fn()
    class FakeSensor {
      start = vi.fn()
      stop = stopSpy
      addEventListener = vi.fn()
      removeEventListener = vi.fn()
    }
    vi.stubGlobal('Accelerometer', FakeSensor)

    const intervalId = 77
    const setSpy = vi
      .spyOn(window, 'setInterval')
      .mockReturnValue(intervalId as unknown as ReturnType<typeof setInterval>)
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    const clearSpy = vi.spyOn(window, 'clearInterval')

    const wrapper = mountWithPlugins(SensorsTest)
    wrapper.unmount()

    expect(removeSpy).toHaveBeenCalledWith('deviceorientation', expect.any(Function))
    expect(removeSpy).toHaveBeenCalledWith('devicemotion', expect.any(Function))
    expect(clearSpy).toHaveBeenCalledWith(intervalId)
    expect(stopSpy).toHaveBeenCalled()

    setSpy.mockRestore()
    removeSpy.mockRestore()
    clearSpy.mockRestore()
  })
})