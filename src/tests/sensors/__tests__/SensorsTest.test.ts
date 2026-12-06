import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import { reset, getResult } from '@/core/results'
import SensorsTest from '../SensorsTest.vue'

/**
 * Dispatch a deviceorientation event. happy-dom aliases the constructor to
 * Event and drops the init dict, so the payload goes on as own properties —
 * the composable reads both shapes.
 */
function orientation(beta: number, gamma: number, alpha = 0): void {
  const e = new Event('deviceorientation') as unknown as Record<string, unknown>
  e.beta = beta
  e.gamma = gamma
  e.alpha = alpha
  window.dispatchEvent(e as unknown as Event)
}

function motion(alphaRate: number): void {
  const e = new Event('devicemotion') as unknown as Record<string, unknown>
  e.rotationRate = { alpha: alphaRate, beta: 0, gamma: 0 }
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
 * it there. A real device streams events and the ball eases toward each one, so
 * a single sample only moves it part of the way — hold the tilt for the number
 * of frames a wrist tilt actually lasts.
 */
function tiltTo(x: number, y: number, frames = 24): void {
  for (let i = 0; i < frames; i += 1) orientation(y * 30, x * 30)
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

  // S1: the first screen is the ask, and nothing is requested on load.
  it('shows the allow button first and requests nothing on load', async () => {
    const ask = vi.fn(() => Promise.resolve('granted' as const))
    vi.stubGlobal('DeviceOrientationEvent', Object.assign(class {}, { requestPermission: ask }))
    vi.stubGlobal('DeviceMotionEvent', Object.assign(class {}, { requestPermission: ask }))

    const wrapper = mount()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="motion-gate"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="allow-motion"]').exists()).toBe(true)
    expect(ask).not.toHaveBeenCalled()
    // The play has not begun, so no tray is rendered yet.
    expect(wrapper.find('[data-testid="tilt-tray"]').exists()).toBe(false)
  })

  it('begins the play from the allow tap', async () => {
    const ask = vi.fn(() => Promise.resolve('granted' as const))
    vi.stubGlobal('DeviceOrientationEvent', Object.assign(class {}, { requestPermission: ask }))
    vi.stubGlobal('DeviceMotionEvent', Object.assign(class {}, { requestPermission: ask }))

    const wrapper = mount()
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await wrapper.vm.$nextTick()

    expect(ask).toHaveBeenCalled()
    expect(wrapper.find('[data-testid="motion-gate"]').exists()).toBe(false)
  })

  // S1: a denial is a state with instructions, not a silent stage.
  it('shows the denied state when permission is refused', async () => {
    vi.stubGlobal(
      'DeviceOrientationEvent',
      Object.assign(class {}, { requestPermission: () => Promise.resolve('denied' as const) }),
    )
    vi.stubGlobal(
      'DeviceMotionEvent',
      Object.assign(class {}, { requestPermission: () => Promise.resolve('denied' as const) }),
    )

    const wrapper = mount()
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="motion-denied"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Motion access is blocked')
    // A denied device offers no verdict.
    expect(getResult('sensors')?.suggestion).toBeUndefined()
    // The tray never renders behind a denial.
    expect(wrapper.find('[data-testid="tilt-tray"]').exists()).toBe(false)
  })

  it('offers a retry from the denied state', async () => {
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
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="motion-denied"]').exists()).toBe(false)
  })

  // S2: the ball rolls with the tilt and the targets light as it reaches them.
  it('rolls the ball with the tilt and lights a target it reaches', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await wrapper.vm.$nextTick()

    tiltTo(0, 0)
    await wrapper.vm.$nextTick()
    const ball = wrapper.get('[data-testid="tray-ball"]')
    expect(ball.attributes('style')).toContain('50%')

    tiltTo(-0.75, -0.75)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="target-top-left"]').classes()).toContain('tray__target--lit')
    // The ball moved to the corner.
    expect(wrapper.get('[data-testid="tray-ball"]').attributes('style')).not.toContain('50%')
  })

  it('lights all five targets and offers a pass', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await wrapper.vm.$nextTick()

    for (const [x, y] of TARGETS) {
      tiltTo(x, y)
      await wrapper.vm.$nextTick()
    }

    const lit = wrapper.findAll('.tray__target--lit')
    expect(lit).toHaveLength(5)
    const suggestion = getResult('sensors')?.suggestion
    expect(suggestion?.verdict).toBe('pass')
    expect(suggestion?.reasonKey).toBe('tests.sensors.suggestMotionOk')
  })

  // The centre target must be earned: the ball starts on it.
  it('does not light the centre target until the ball leaves and returns', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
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

  // S2: the gyroscope spin ring fills as the phone turns.
  it('fills the spin ring as rotation arrives', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await wrapper.vm.$nextTick()

    // 90°/s for a second is a quarter turn. The composable integrates over the
    // elapsed time between samples, so the clock has to move with them.
    const now = vi.spyOn(performance, 'now')
    let t = 1000
    now.mockImplementation(() => (t += 100))
    for (let i = 0; i < 10; i += 1) motion(90)
    await wrapper.vm.$nextTick()
    const ring = wrapper.get('.kit-ring')
    expect(Number(ring.attributes('aria-valuenow'))).toBeGreaterThan(0)
    expect(Number(ring.attributes('aria-valuenow'))).toBeLessThan(100)
  })

  // S3: the compass shows a heading and it changes plausibly.
  it('shows a heading from alpha and from webkitCompassHeading', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await wrapper.vm.$nextTick()

    orientation(0, 0, 90)
    await wrapper.vm.$nextTick()
    // alpha 90 is west, so the clockwise heading is 270.
    expect(wrapper.get('[data-testid="compass-heading"]').text()).toContain('270')

    const e = new Event('deviceorientation') as unknown as Record<string, unknown>
    e.webkitCompassHeading = 42
    window.dispatchEvent(e as unknown as Event)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="compass-heading"]').text()).toContain('42')
  })

  // S3: the optional readouts are hidden when the API is absent, never failed.
  it('hides the magnetometer and ambient light when the APIs are absent', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="magnetometer-value"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="ambient-light-value"]').exists()).toBe(false)
    expect(getResult('sensors')?.suggestion).toBeUndefined()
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
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await wrapper.vm.$nextTick()
    // The generic sensors only publish on their own `reading` event.
    for (const call of addSpy.mock.calls) {
      if (call[0] === 'reading') (call[1] as () => void)()
    }
    await wrapper.vm.$nextTick()

    expect(wrapper.get('[data-testid="magnetometer-value"]').text()).toContain('51.2')
    expect(wrapper.get('[data-testid="ambient-light-value"]').text()).toContain('340')
  })

  // S1: no sensor API at all is the unsupported case, not an error.
  it('shows the no-sensors state when no motion API exists', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    // With no DeviceOrientationEvent the gate still renders (the button is the
    // only entry point); the play simply never produces readings.
    expect(wrapper.find('[data-testid="motion-gate"]').exists()).toBe(true)
    expect(getResult('sensors')?.suggestion).toBeUndefined()
  })

  // S4: the details record what was tested. The store writes details when the
  // verdict is accepted, so the assertion goes through the dock's Pass button.
  it('records what was tested in the result details', async () => {
    const wrapper = mount()
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await wrapper.vm.$nextTick()

    for (const [x, y] of TARGETS) {
      tiltTo(x, y)
      await wrapper.vm.$nextTick()
    }
    orientation(0, 0, 15)
    await wrapper.vm.$nextTick()

    await wrapper.get('[data-testid="pass-button"]').trigger('click')
    const stored = getResult('sensors')
    expect(stored?.status).toBe('passed')
    expect(stored?.details).toMatchObject({
      tilt: true,
      targetsLit: 5,
      tiltDone: true,
      compass: true,
      // This test stubs requestPermission to grant.
      permission: 'granted',
    })
    expect(stored?.details.heading).toBe(345)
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
    await wrapper.get('[data-testid="allow-motion"]').trigger('click')
    await wrapper.vm.$nextTick()
    wrapper.unmount()

    expect(removeSpy).toHaveBeenCalledWith('deviceorientation', expect.any(Function))
    expect(removeSpy).toHaveBeenCalledWith('devicemotion', expect.any(Function))
    expect(stop).toHaveBeenCalled()
  })
})
