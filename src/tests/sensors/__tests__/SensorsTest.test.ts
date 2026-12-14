import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountWithPlugins } from '@/test-utils/mount'
import { reset, getResult, setLive } from '@/core/results'
import { computeScore } from '@/core/score'
import SensorsTest from '../SensorsTest.vue'

/**
 * Dispatch a deviceorientation event. happy-dom aliases the constructor to
 * Event and drops the init dict, so the payload goes on as own properties —
 * the composable reads both shapes.
 */
function orientation(beta: number, gamma: number, extra?: Record<string, unknown>): void {
  const e = new Event('deviceorientation') as unknown as Record<string, unknown>
  e.beta = beta
  e.gamma = gamma
  e.alpha = 0
  Object.assign(e, extra ?? {})
  window.dispatchEvent(e as unknown as Event)
}

function motion(alphaRate: number): void {
  const e = new Event('devicemotion') as unknown as Record<string, unknown>
  e.rotationRate = { alpha: alphaRate, beta: 0, gamma: 0 }
  window.dispatchEvent(e as unknown as Event)
}

/** A devicemotion event carrying only gravity, as some Android browsers send. */
function motionGravity(x: number, y: number, z: number, rotationRate = 90): void {
  const e = new Event('devicemotion') as unknown as Record<string, unknown>
  e.rotationRate = { alpha: rotationRate, beta: 0, gamma: 0 }
  e.accelerationIncludingGravity = { x, y, z }
  window.dispatchEvent(e as unknown as Event)
}

/** The five target centres, in the order the tray renders them. */
const TARGETS: Array<[number, number]> = [
  [-0.75, -0.75],
  [0.75, -0.75],
  [-0.75, 0.75],
  [0.75, 0.75],
  [0, 0],
]

/**
 * Tilt to a normalised tray position (the composable divides by 30°) and hold
 * it there. The first sample after the start is captured as the zero offset, so
 * every tilt is relative to a level start.
 */
function tiltTo(x: number, y: number, frames = 24): void {
  for (let i = 0; i < frames; i += 1) orientation(y * 30, x * 30)
}

/** Stub the iOS permission ask. The user agent is what marks a browser as
 *  needing a tap, so it is stubbed alongside the constructors. */
function stubPermission(result: 'granted' | 'denied' = 'granted'): ReturnType<typeof vi.fn> {
  vi.stubGlobal('navigator', { userAgent: 'iPhone', maxTouchPoints: 5 })
  const ask = vi.fn(() => Promise.resolve(result))
  vi.stubGlobal('DeviceOrientationEvent', Object.assign(class {}, { requestPermission: ask }))
  vi.stubGlobal('DeviceMotionEvent', Object.assign(class {}, { requestPermission: ask }))
  return ask
}

describe('SensorsTest motion play', () => {
  const mounted: Array<{ unmount: () => void }> = []

  function mount() {
    const wrapper = mountWithPlugins(SensorsTest)
    mounted.push(wrapper)
    return wrapper
  }

  beforeEach(() => {
    reset()
  })

  afterEach(() => {
    while (mounted.length > 0) mounted.pop()!.unmount()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  // S1: the ask appears only where the browser requires one (iOS).
  it('shows the allow button first and requests nothing on load', async () => {
    const ask = stubPermission()

    const wrapper = mount()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="motion-gate"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="allow-motion"]').exists()).toBe(true)
    expect(ask).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="tilt-tray"]').exists()).toBe(false)
  })

  // Item 3: with no permission API the play starts by itself, with no tap.
  it('starts without a gate where no permission is needed', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="motion-gate"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="motion-prompt"]').exists()).toBe(true)
  })

  it('begins the play from the allow tap', async () => {
    const ask = stubPermission()

    const wrapper = mount()
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await wrapper.vm.$nextTick()

    expect(ask).toHaveBeenCalled()
    expect(wrapper.find('[data-testid="motion-gate"]').exists()).toBe(false)
  })

  // Item 1: readings before the tap are ignored, so nothing unlocks early.
  it('ignores readings that arrive before the allow tap', async () => {
    stubPermission()

    const wrapper = mount()
    await wrapper.vm.$nextTick()

    for (const [x, y] of TARGETS) tiltTo(x, y)
    motion(360)
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="tilt-tray"]').exists()).toBe(false)
    expect(getResult('sensors')?.suggestion).toBeUndefined()
  })

  // A denial is a state with instructions, not a silent stage — and the play
  // never starts behind it, so no live state leaks into the stage area.
  it('shows the denied state when permission is refused', async () => {
    stubPermission('denied')

    const wrapper = mount()
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await flushPromises()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="motion-denied"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Motion access is blocked')
    expect(getResult('sensors')?.suggestion).toBeUndefined()
    expect(wrapper.find('[data-testid="tilt-tray"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="live-badge"]').exists()).toBe(false)
  })

  // Item 1: while the ask is in flight, the play has not begun. A second tap
  // must not fire the ask again or count readings early.
  it('ignores a second tap while the permission ask is in flight', async () => {
    vi.stubGlobal('navigator', { userAgent: 'iPhone', maxTouchPoints: 5 })
    const resolvers: Array<(v: 'granted') => void> = []
    const ask = vi.fn(
      () =>
        new Promise<'granted'>((resolve) => {
          resolvers.push(resolve)
        }),
    )
    vi.stubGlobal('DeviceOrientationEvent', Object.assign(class {}, { requestPermission: ask }))
    vi.stubGlobal('DeviceMotionEvent', Object.assign(class {}, { requestPermission: ask }))

    const wrapper = mount()
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    expect(ask).toHaveBeenCalledTimes(2)

    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    expect(ask).toHaveBeenCalledTimes(2)

    tiltTo(0, 0)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="tilt-tray"]').exists()).toBe(false)

    for (const resolve of resolvers) resolve('granted')
    await flushPromises()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="motion-gate"]').exists()).toBe(false)
  })

  // Item 1: the gate must apply to every stream. Generic-sensor readings that
  // arrive before the tap are ignored, like the event streams.
  it('ignores generic sensor readings that arrive before the allow tap', async () => {
    stubPermission()
    const handlers: Array<() => void> = []
    class FakeSensor {
      x = 51.2
      illuminance = 340
      start = vi.fn()
      stop = vi.fn()
      addEventListener = (_type: string, fn: () => void) => {
        handlers.push(fn)
      }
      removeEventListener = vi.fn()
    }
    vi.stubGlobal('Magnetometer', FakeSensor)
    vi.stubGlobal('AmbientLightSensor', FakeSensor)

    const wrapper = mount()
    await wrapper.vm.$nextTick()
    for (const fn of handlers) fn()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="magnetometer-value"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="ambient-light-value"]').exists()).toBe(false)

    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await flushPromises()
    for (const fn of handlers) fn()
    await wrapper.vm.$nextTick()

    expect(wrapper.get('[data-testid="magnetometer-value"]').text()).toContain('51.2')
    expect(wrapper.get('[data-testid="ambient-light-value"]').text()).toContain('340')
  })

  it('offers a retry from the denied state', async () => {
    vi.stubGlobal('navigator', { userAgent: 'iPhone', maxTouchPoints: 5 })
    let result: 'denied' | 'granted' = 'denied'
    const ask = vi.fn(() => Promise.resolve(result))
    vi.stubGlobal('DeviceOrientationEvent', Object.assign(class {}, { requestPermission: ask }))
    vi.stubGlobal('DeviceMotionEvent', Object.assign(class {}, { requestPermission: ask }))

    const wrapper = mount()
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="motion-denied"]').exists()).toBe(true)

    result = 'granted'
    await wrapper.get('[data-testid="denied-retry"]').trigger('click')
    await flushPromises()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="motion-denied"]').exists()).toBe(false)
  })

  // Item 9: both asks go out from the one tap, not one after the other.
  it('asks both permissions from the same tap', async () => {
    vi.stubGlobal('navigator', { userAgent: 'iPhone', maxTouchPoints: 5 })
    const askDO = vi.fn(() => Promise.resolve('granted' as const))
    const askDM = vi.fn(() => Promise.resolve('granted' as const))
    vi.stubGlobal('DeviceOrientationEvent', Object.assign(class {}, { requestPermission: askDO }))
    vi.stubGlobal('DeviceMotionEvent', Object.assign(class {}, { requestPermission: askDM }))

    const wrapper = mount()
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await flushPromises()

    expect(askDO).toHaveBeenCalledTimes(1)
    expect(askDM).toHaveBeenCalledTimes(1)
  })

  // S2: the ball rolls with the tilt and the targets light as it reaches them.
  it('rolls the ball with the tilt and lights a target it reaches', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    tiltTo(0, 0)
    await wrapper.vm.$nextTick()

    expect(wrapper.get('[data-testid="tray-ball"]').attributes('style')).toContain('50%')

    tiltTo(-0.75, -0.75)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="target-top-left"]').classes()).toContain('tray__target--lit')
  })

  it('lights all five targets and offers a pass', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    tiltTo(0, 0)
    await wrapper.vm.$nextTick()

    for (const [x, y] of TARGETS) {
      tiltTo(x, y)
      await wrapper.vm.$nextTick()
    }

    expect(wrapper.findAll('.tray__target--lit')).toHaveLength(5)
    const suggestion = getResult('sensors')?.suggestion
    expect(suggestion?.verdict).toBe('pass')
    expect(suggestion?.reasonKey).toBe('tests.sensors.suggestMotionOk')
  })

  it('does not light the centre target until the ball leaves and returns', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    tiltTo(0, 0)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="target-centre"]').classes()).not.toContain(
      'tray__target--lit',
    )

    tiltTo(-0.75, -0.75)
    await wrapper.vm.$nextTick()
    tiltTo(0, 0)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="target-centre"]').classes()).toContain('tray__target--lit')
  })

  // Item 13: a natural reading angle is zeroed, and Recentre re-zeroes it.
  it('zeroes the tray at the angle the phone is held at', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    // Held at 24° / 18° when the play starts.
    orientation(24, 18)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="tray-ball"]').attributes('style')).toContain('50%')

    // Recentre at a new angle, then hold it: still centred.
    orientation(40, 10)
    await wrapper.get('[data-testid="recentre"]').trigger('click')
    for (let i = 0; i < 24; i += 1) orientation(40, 10)
    await wrapper.vm.$nextTick()
    const centred = wrapper.get('[data-testid="tray-ball"]').attributes('style') ?? ''
    const [leftPct, topPct] = centred
      .split(';')
      .map((part) => parseFloat(part.split(':')[1] ?? ''))
      .filter((n) => Number.isFinite(n))
    expect(Math.abs((leftPct ?? -1) - 50)).toBeLessThan(0.1)
    expect(Math.abs((topPct ?? -1) - 50)).toBeLessThan(0.1)
  })

  // S2: the gyroscope spin ring fills as the phone turns.
  it('fills the spin ring as rotation arrives', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    orientation(0, 0)

    const now = vi.spyOn(performance, 'now')
    let t = 1000
    now.mockImplementation(() => (t += 100))
    for (let i = 0; i < 10; i += 1) {
      orientation(0, 0)
      motion(90)
    }
    await wrapper.vm.$nextTick()

    const ring = wrapper.get('.kit-ring')
    expect(Number(ring.get('progress').attributes('value'))).toBeGreaterThan(0)
    expect(Number(ring.get('progress').attributes('value'))).toBeLessThan(100)
  })

  // Item 2: a wobble must not fill the ring.
  it('does not complete the spin from a back-and-forth wobble', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    orientation(0, 0)

    const now = vi.spyOn(performance, 'now')
    let t = 1000
    now.mockImplementation(() => (t += 100))
    for (let i = 0; i < 200; i += 1) {
      orientation(0, 0)
      motion(i % 2 === 0 ? 300 : -300)
    }
    await wrapper.vm.$nextTick()

    // The wobble cancels instead of banking a turn: the ring never fills.
    const ring = wrapper.get('.kit-ring')
    expect(Number(ring.get('progress').attributes('value'))).toBeLessThan(10)
  })

  // Item 2: the tilt game's wrist motion is not flat, so it must not count.
  // The flatness must come from the orientation stream, which is the only
  // place beta/gamma exist; a devicemotion event carries neither.
  it('ignores rotation while the phone is held upright', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()

    const now = vi.spyOn(performance, 'now')
    let t = 1000
    now.mockImplementation(() => (t += 100))
    for (let i = 0; i < 40; i += 1) {
      orientation(60, 0)
      motion(90)
    }
    await wrapper.vm.$nextTick()

    expect(Number(wrapper.get('.kit-ring').get('progress').attributes('value'))).toBe(0)
  })

  it('counts rotation only once the phone is flat', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()

    const now = vi.spyOn(performance, 'now')
    let t = 1000
    now.mockImplementation(() => (t += 100))

    // Upright first: the wrist motion alone must not bank a turn. The ring
    // renders once a rate has arrived, but it must still read zero.
    for (let i = 0; i < 20; i += 1) {
      orientation(60, 0)
      motion(90)
    }
    await wrapper.vm.$nextTick()
    expect(Number(wrapper.get('.kit-ring').get('progress').attributes('value'))).toBe(0)

    // Flat on the table: the same rate now counts.
    for (let i = 0; i < 10; i += 1) {
      orientation(0, 0)
      motion(90)
    }
    await wrapper.vm.$nextTick()
    expect(Number(wrapper.get('.kit-ring').get('progress').attributes('value'))).toBeGreaterThan(0)
  })

  it('derives flatness from gravity when no orientation stream arrives', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()

    const now = vi.spyOn(performance, 'now')
    let t = 1000
    now.mockImplementation(() => (t += 100))

    // Gravity straight down the z axis: the phone is flat.
    for (let i = 0; i < 10; i += 1) motionGravity(0, 0, 9.81)
    await wrapper.vm.$nextTick()
    const flat = Number(wrapper.get('.kit-ring').get('progress').attributes('value'))
    expect(flat).toBeGreaterThan(0)

    // Gravity along y: the phone is upright, so rotation stops counting.
    for (let i = 0; i < 10; i += 1) motionGravity(0, 9.81, 0)
    await wrapper.vm.$nextTick()
    expect(Number(wrapper.get('.kit-ring').get('progress').attributes('value'))).toBe(flat)
  })

  // Item 12: Recentre re-zeroes the tray; it must not clear the targets the
  // player already reached.
  it('recentres the ball without clearing targets already reached', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    tiltTo(0, 0)
    tiltTo(-0.75, -0.75)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="target-top-left"]').classes()).toContain('tray__target--lit')

    await wrapper.get('[data-testid="recentre"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="target-top-left"]').classes()).toContain('tray__target--lit')
  })

  // Item 4: only absolute sources produce a heading; a relative alpha does not.
  it('shows a heading from webkitCompassHeading and from an absolute event', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()

    orientation(0, 0, { webkitCompassHeading: 42 })
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="compass-heading"]').text()).toContain('42')

    orientation(0, 0, { absolute: true, alpha: 90 })
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="compass-heading"]').text()).toContain('90')
  })

  // Item 4: compass support is only true once an absolute source has actually
  // produced a heading, never just because a stream is attached. A pass is
  // earned on the tray alone, so an incomplete tray honestly records that no
  // compass was ever available.
  it('keeps compass support false until an absolute heading arrives', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    orientation(0, 0, { alpha: 90 })
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="compass-heading"]').exists()).toBe(false)

    tiltTo(0, 0)
    for (const [x, y] of TARGETS) tiltTo(x, y)
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="pass-button"]').trigger('click')

    expect(getResult('sensors')?.details).toMatchObject({
      tiltDone: true,
      compass: false,
      heading: -1,
    })
  })

  // Item 2: spin support is only true once a rotation rate has actually
  // arrived, so a rates-less stream cannot hold the pass hostage.
  it('keeps spin support false when no rotation rate ever arrives', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    tiltTo(0, 0)
    for (const [x, y] of TARGETS) tiltTo(x, y)
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="pass-button"]').trigger('click')

    expect(getResult('sensors')?.details).toMatchObject({ tiltDone: true, spin: false })
  })

  it('hides the compass for a relative alpha with no absolute flag', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()

    orientation(0, 0, { alpha: 90 })
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="compass-heading"]').exists()).toBe(false)
    // One reading earns no verdict: the tray is nowhere near finished.
    expect(getResult('sensors')?.suggestion).toBeUndefined()
  })

  it('ticks the compass once the heading has moved', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()

    orientation(0, 0, { absolute: true, alpha: 0 })
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="compass-moved"]').exists()).toBe(false)

    orientation(0, 0, { absolute: true, alpha: 90 })
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="compass-moved"]').exists()).toBe(true)
  })

  // Item 3: no readings within the window is a stated outcome with a way out.
  it('shows the no-sensors state when no readings arrive', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mount()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-testid="no-sensors"]').exists()).toBe(false)

      await vi.advanceTimersByTimeAsync(2100)
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-testid="no-sensors"]').exists()).toBe(true)
      expect(wrapper.text()).toContain('No motion sensors detected')
      // A stated outcome is skippable, and the play has proved nothing, so
      // no pass is offered behind it.
      expect(wrapper.find('[data-testid="skip-sensors"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="tilt-tray"]').exists()).toBe(false)

      wrapper.get('[data-testid="skip-sensors"]').trigger('click')
      expect(getResult('sensors')?.status).toBe('skipped')
    } finally {
      vi.useRealTimers()
    }
  })

  // Item 6: a phone play that proves nothing is never reported as "not run".
  // The score counts a skipped module apart from an untested one, so the report
  // says "skipped" rather than "not run".
  it('counts a phone with no verdict as skipped, never as not run', () => {
    const s = computeScore(
      { sensors: { id: 'sensors', status: 'skipped', durationMs: 0, details: {} } },
      ['sensors'],
    )
    expect(s.skipped).toBe(1)
    expect(s.untested).toBe(0)
  })

  it('cancels the no-sensors state as soon as a reading arrives', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mount()
      await wrapper.vm.$nextTick()
      await vi.advanceTimersByTimeAsync(1500)
      orientation(0, 0)
      await wrapper.vm.$nextTick()
      await vi.advanceTimersByTimeAsync(1000)
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-testid="no-sensors"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="tilt-tray"]').exists()).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  // S3: the optional readouts are hidden when the API is absent, never failed.
  it('hides the magnetometer and ambient light when the APIs are absent', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="magnetometer-value"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="ambient-light-value"]').exists()).toBe(false)
  })

  it('shows the magnetometer and ambient light when the APIs report', async () => {
    const addSpy = vi.fn()
    class FakeSensor {
      x = 51.2
      illuminance = 340
      start = vi.fn()
      stop = vi.fn()
      addEventListener = addSpy
      removeEventListener = vi.fn()
    }
    vi.stubGlobal('Magnetometer', FakeSensor)
    vi.stubGlobal('AmbientLightSensor', FakeSensor)

    const wrapper = mount()
    await wrapper.vm.$nextTick()
    for (const call of addSpy.mock.calls) {
      if (call[0] === 'reading') (call[1] as () => void)()
    }
    await wrapper.vm.$nextTick()

    expect(wrapper.get('[data-testid="magnetometer-value"]').text()).toContain('51.2')
    expect(wrapper.get('[data-testid="ambient-light-value"]').text()).toContain('340')
  })

  // Item 12: the stage reads Live once the play is under way, not Idle.
  it('marks the stage live while readings stream', async () => {
    stubPermission()
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    // Still on the gate: nothing is live yet.
    expect(wrapper.find('[data-testid="live-badge"]').exists()).toBe(false)

    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await flushPromises()
    // The store owns "Live": a module is live while it reports readings.
    setLive('sensors', true)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="live-badge"]').exists()).toBe(true)
  })

  // Item 8: the rotation step needs landscape AND back to portrait.
  it('ticks the rotation step only after landscape and back', async () => {
    const listeners: Record<string, () => void> = {}
    const so = {
      type: 'portrait-primary',
      angle: 0,
      addEventListener: (type: string, fn: () => void) => {
        listeners[type] = fn
      },
      removeEventListener: vi.fn(),
    }
    vi.stubGlobal('screen', { orientation: so })

    const wrapper = mount()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="rotation-done"]').exists()).toBe(false)

    so.type = 'landscape-primary'
    listeners.change?.()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="rotation-done"]').exists()).toBe(false)

    so.type = 'portrait-primary'
    listeners.change?.()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="rotation-done"]').exists()).toBe(true)
  })

  // S4: the details record what was tested.
  it('records what was tested in the result details', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    tiltTo(0, 0)
    await wrapper.vm.$nextTick()

    for (const [x, y] of TARGETS) {
      tiltTo(x, y)
      await wrapper.vm.$nextTick()
    }
    orientation(0, 0, { absolute: true, alpha: 15 })
    await wrapper.vm.$nextTick()

    await wrapper.get('[data-testid="pass-button"]').trigger('click')
    const stored = getResult('sensors')
    expect(stored?.status).toBe('passed')
    expect(stored?.details).toMatchObject({
      tilt: true,
      targetsLit: 5,
      tiltDone: true,
      compass: true,
      heading: 15,
      permission: 'not-required',
    })
    expect(stored?.metrics?.map((m) => m.key)).toEqual(
      expect.arrayContaining(['targetsLit', 'spin', 'heading']),
    )
  })

  // Cleanup: every listener and generic sensor is released on unmount.
  it('removes listeners and stops generic sensors on unmount', async () => {
    const stop = vi.fn()
    class FakeSensor {
      start = vi.fn()
      stop = stop
      addEventListener = vi.fn()
      removeEventListener = vi.fn()
    }
    vi.stubGlobal('Magnetometer', FakeSensor)
    const removeSpy = vi.spyOn(window, 'removeEventListener')

    const wrapper = mount()
    await wrapper.vm.$nextTick()
    orientation(0, 0)
    await wrapper.vm.$nextTick()
    wrapper.unmount()

    expect(removeSpy).toHaveBeenCalledWith('deviceorientation', expect.any(Function))
    expect(removeSpy).toHaveBeenCalledWith('devicemotion', expect.any(Function))
    expect(removeSpy).toHaveBeenCalledWith('deviceorientationabsolute', expect.any(Function))
    expect(stop).toHaveBeenCalled()
  })
})
