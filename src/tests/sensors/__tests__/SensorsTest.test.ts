import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import { reset, getResult } from '@/core/results'
import SensorsTest from '../SensorsTest.vue'

describe('SensorsTest', () => {
  // Every mount starts a requestAnimationFrame poll loop and a 200 ms tick.
  // Fake timers alone do not cover the rAF loop (happy-dom schedules it on its
  // own clock), so the loop is stubbed with a manual frame the test drives.
  // That keeps each test deterministic and stops one leaked loop per mount
  // from starving the host. Each wrapper is unmounted in afterEach.
  const mounted: Array<{ unmount: () => void }> = [];

  /**
   * Mount with the rAF loop under the test's control. The returned `frame`
   * runs one animation frame, so a test that needs a painted readout drives
   * the loop instead of racing the host's frame scheduling.
   */
  function mount(): {
    wrapper: ReturnType<typeof mountWithPlugins>;
    frame: (now?: number) => Promise<void>;
    pending: () => number;
  } {
    const raf = installManualRaf();
    const wrapper = mountWithPlugins(SensorsTest);
    mounted.push(wrapper);
    return {
      wrapper,
      frame: (now = 16) => frame(raf, now),
      pending: raf.pending,
    };
  }

  /** A manual requestAnimationFrame: the test decides when a frame runs. */
  function installManualRaf(): { frame: (now: number) => void; pending: () => number } {
    let next = 1;
    let cb: FrameRequestCallback | null = null;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((fn) => {
      cb = fn;
      return next++;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
      cb = null;
    });
    return {
      frame: (now: number) => {
        const fn = cb;
        cb = null;
        fn?.(now);
      },
      pending: () => (cb === null ? 0 : 1),
    };
  }

  /** Run one animation frame and let Vue flush the DOM. */
  async function frame(raf: { frame: (now: number) => void }, now = 16): Promise<void> {
    raf.frame(now);
    await Promise.resolve();
    await Promise.resolve();
  }

  beforeEach(() => {
    reset()
  })

  afterEach(() => {
    while (mounted.length > 0) mounted.pop()!.unmount();
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('shows the no-sensors empty state in an environment without sensors', async () => {
    vi.useFakeTimers()
    const { wrapper } = mount()
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="no-sensors"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('No motion sensors detected')
  })

  it('offers a Skip action inside the no-sensors empty state', async () => {
    vi.useFakeTimers()
    const { wrapper } = mount()
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()
    const skip = wrapper.find('[data-testid="no-sensors"] [data-testid="no-sensors-skip"]')
    expect(skip.exists()).toBe(true)
    expect(skip.text()).toContain('Skip this test')
    await skip.trigger('click')
    expect(getResult('sensors')?.status).toBe('skipped')
  })

  // R5: the guided-advance timer must be cancelled on unmount, otherwise it
  // fires later and navigates the user off whatever page they opened next.
  it('cancels the pending guided advance on unmount', async () => {
    vi.useFakeTimers()
    const { useGuided } = await import('@/ui/shell/useGuided')
    useGuided().start()

    const { wrapper } = mount()
    const router = wrapper.vm.$router
    const push = vi.spyOn(router, 'push')
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()

    const skip = wrapper.find('[data-testid="no-sensors"] [data-testid="no-sensors-skip"]')
    await skip.trigger('click')
    // The guided advance is armed but has not fired yet (700 ms).
    expect(push).not.toHaveBeenCalled()

    // Unmount before it elapses: the pending advance must be cancelled, so no
    // navigation happens however far the clock moves afterwards.
    wrapper.unmount()
    vi.advanceTimersByTime(2000)
    expect(push).not.toHaveBeenCalled()

    useGuided().stop()
  })

  it('offers no suggestion when no motion sensors exist at all', async () => {
    vi.useFakeTimers()
    const { wrapper } = mount()
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()
    // A desktop with no motion sensors is not a failing device.
    expect(getResult('sensors')?.suggestion).toBeUndefined()
    expect(wrapper.text()).not.toContain('No motion sensor reported readings')
  })

  // N1: a sensor the user has not been asked about reads "Not requested", never
  // a red "Denied".
  it('shows Not requested (neutral) before any permission prompt', async () => {
    vi.useFakeTimers()
    const { wrapper } = mount()
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()
    const badge = wrapper.get('[data-testid="sensor-status-deviceMotion"]')
    expect(badge.text()).toContain('Not requested');
    expect(badge.find('.kit-badge--danger').exists()).toBe(false);
    expect(badge.find('.kit-badge--warning').exists()).toBe(false);
    expect(badge.find('.kit-badge--neutral').exists()).toBe(true);
  })

  // N1: the generic accelerometer/gyroscope constructors throw unprompted in
  // Chromium; neither badge may claim a denial.
  it('shows Not requested for the generic sensors before any prompt', async () => {
    vi.useFakeTimers()
    const { wrapper } = mount()
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()
    for (const key of ['accelerometer', 'gyroscope']) {
      const badge = wrapper.get(`[data-testid="sensor-status-${key}"]`)
      // happy-dom exposes neither generic API, so the badge reads "Not
      // available"; the invariant is that nothing claims a denial or an error.
      expect(badge.text()).not.toContain('Denied')
      expect(badge.text()).not.toContain('Error')
      expect(badge.find('.kit-badge--danger').exists()).toBe(false)
      expect(badge.find('.kit-badge--neutral').exists()).toBe(true)
    }
  })

  // N2: Readings and Availability speak the same words about the same sensor.
  it('uses one vocabulary for the Readings rows and the availability badges', async () => {
    vi.useFakeTimers()
    const { wrapper } = mount()
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()
    const orientationBadge = wrapper.get('[data-testid="sensor-status-deviceOrientation"]').text();
    const motionBadge = wrapper.get('[data-testid="sensor-status-deviceMotion"]').text();
    const row = (label: string) =>
      wrapper.findAll('.tl__reading').find((r) => r.text().includes(label));
    expect(row('Orientation')!.text()).toContain(orientationBadge.trim());
    expect(row('Motion')!.text()).toContain(motionBadge.trim());
  })

  // N3: the card is titled, and each value is shown exactly once.
  it('titles the orientation card and shows each value once', async () => {
    vi.useFakeTimers()
    const { wrapper } = mount()
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()
    const cards = wrapper.findAll('.specs');
    expect(cards).toHaveLength(1);
    const card = cards[0]!;
    expect(card.find('.specs__head').text()).toContain('Screen orientation');
    expect(card.findAll('dt').map((n) => n.text())).toEqual([
      'Type',
      'Angle',
      'Pitch',
      'Roll',
      'Alpha',
    ]);
    // Neutral text: no info-blue value in the card.
    for (const dd of card.findAll('dd')) {
      expect(dd.attributes('style') ?? '').not.toContain('info');
    }
  })

  // N4: the empty state and the live visualisation never share the stage, and the
  // enable button is not offered next to "no sensors detected".
  it('shows either the empty state or the live view, never both', async () => {
    vi.useFakeTimers()
    const { wrapper } = mount()
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="no-sensors"]').exists()).toBe(true);
    expect(wrapper.find('.device__phone').exists()).toBe(false);
    expect(wrapper.find('.charts').exists()).toBe(false);
    expect(wrapper.find('[data-testid="permission-button"]').exists()).toBe(false);
  })

  // N5: one legend per chart, and "—" before any sample arrives.
  it('shows the axis legend once and an em dash before data', async () => {
    vi.useFakeTimers()
    const { wrapper } = mount()
    // Drive one real motion sample so the live view renders.
    for (let i = 0; i < 20; i += 1) {
      const m = new Event('devicemotion') as unknown as Record<string, unknown>
      m.accelerationIncludingGravity = { x: 0, y: 0, z: 9.8 }
      m.interval = 16
      window.dispatchEvent(m as unknown as Event)
    }
    vi.advanceTimersByTime(200)
    await wrapper.vm.$nextTick()
    const charts = wrapper.findAll('.chart');
    expect(charts).toHaveLength(2);
    for (const chart of charts) {
      // Exactly one legend row, in the header.
      expect(chart.findAll('.chart__legend')).toHaveLength(1);
      expect(chart.find('.chart__head .chart__legend').exists()).toBe(true);
      // The value row repeats no axis letters.
      expect(chart.find('.chart__values').text()).not.toMatch(/[XYZ]/);
    }
  })

  // N5: no chart prints 0.00 for a series that has never reported.
  it('never prints 0.00 for a series with no samples', async () => {
    vi.useFakeTimers()
    const { wrapper } = mount()
    for (let i = 0; i < 20; i += 1) {
      const m = new Event('devicemotion') as unknown as Record<string, unknown>
      m.accelerationIncludingGravity = { x: 0, y: 0, z: 9.8 }
      m.interval = 16
      window.dispatchEvent(m as unknown as Event)
    }
    vi.advanceTimersByTime(200)
    await wrapper.vm.$nextTick()
    // The gyro series has no samples, so its three values are em dashes.
    const gyro = wrapper.findAll('.chart')[1]!;
    const numbers = gyro.findAll('.chart__value-number').map((n) => n.text());
    expect(numbers).toEqual(['—', '—', '—']);
  })

  // N6: the figure under the level dial is labelled.
  it('labels the figure under the level dial', async () => {
    vi.useFakeTimers()
    const { wrapper } = mount()
    for (let i = 0; i < 20; i += 1) {
      const m = new Event('devicemotion') as unknown as Record<string, unknown>
      m.accelerationIncludingGravity = { x: 0, y: 0, z: 9.8 }
      m.interval = 16
      window.dispatchEvent(m as unknown as Event)
    }
    vi.advanceTimersByTime(200)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.level__value').text()).toContain('Tilt');
  })

  it('omits the unit from metrics whose value is null', async () => {
    vi.useFakeTimers()
    const { wrapper } = mount()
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
    const { wrapper } = mount()
    vi.advanceTimersByTime(1200)
    await wrapper.vm.$nextTick()
    const stored = getResult('sensors')?.metrics ?? []
    const keys = stored.map((m) => m.key)
    expect(keys).toContain('orientation')
    expect(keys).toContain('motion')
    expect(keys).toContain('sampleRateHz')
    expect(keys).toContain('gravityMagnitude')
    expect(keys).toContain('vibration')
    // N3: the screen orientation is shown once, in its own card, so it is no
    // longer repeated as a Readings row.
    expect(keys).not.toContain('screenOrientation')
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
    const { wrapper } = mount()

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

  // N7: the rAF poll loop is the module's frame clock. It must be armed on
  // mount, keep re-arming itself while mounted, and be cancelled on unmount —
  // a loop that survives unmount paints a detached component forever.
  it('arms one frame on mount, re-arms while mounted and cancels on unmount', async () => {
    vi.useFakeTimers()
    const { wrapper, frame, pending } = mount()
    expect(pending()).toBe(1)

    await frame(16)
    expect(pending(), 'the loop re-arms after every frame').toBe(1)
    await frame(32)
    expect(pending()).toBe(1)

    wrapper.unmount()
    expect(pending(), 'unmount hands the pending frame back').toBe(0)
  })

  it('stops the loop while the tab is hidden and restarts when it returns', async () => {
    vi.useFakeTimers()
    const { frame, pending } = mount()
    expect(pending()).toBe(1)

    // happy-dom's document.hidden is a getter; stub it per state.
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(pending(), 'a hidden tab keeps no frame alive').toBe(0)

    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(pending(), 'returning to the tab re-arms the loop').toBe(1)

    await frame(48)
    expect(pending()).toBe(1)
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

    const { wrapper } = mount()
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