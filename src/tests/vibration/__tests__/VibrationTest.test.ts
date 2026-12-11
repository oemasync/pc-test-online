import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import { getResult, reset } from '@/core/results'

const mountTest = async () => {
  const VibrationTest = (await import('../VibrationTest.vue')).default
  return mountWithPlugins(VibrationTest)
}

describe('VibrationTest', () => {
  let vibrate: ReturnType<typeof vi.fn>

  beforeEach(() => {
    reset()
    vibrate = vi.fn(() => true)
    Object.defineProperty(navigator, 'vibrate', {
      value: vibrate,
      configurable: true,
      writable: true,
    })
  })

  afterEach(() => {
    delete (navigator as { vibrate?: unknown }).vibrate
    vi.restoreAllMocks()
  })

  it('shows the unsupported card on a browser without the API', async () => {
    delete (navigator as { vibrate?: unknown }).vibrate
    const wrapper = await mountTest()
    expect(wrapper.find('[data-testid="vibration-unsupported"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="vibration-play-short"]').exists()).toBe(false)
  })

  it('plays a pattern from a tap and records the call', async () => {
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="vibration-play-short"]').trigger('click')
    expect(vibrate).toHaveBeenCalledWith(120)
    expect(wrapper.get('[data-testid="vibration-progress"]').text()).toContain('0 of 2')
  })

  it('keeps Pass locked until two distinct patterns are felt', async () => {
    const wrapper = await mountTest()
    const pass = wrapper.get('[data-testid="pass-button"]')
    expect(pass.attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="vibration-play-short"]').trigger('click')
    await wrapper.get('[data-testid="vibration-confirm-short"]').trigger('click')
    expect(wrapper.get('[data-testid="vibration-progress"]').text()).toContain('1 of 2')
    expect(wrapper.get('[data-testid="pass-button"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="vibration-play-long"]').trigger('click')
    await wrapper.get('[data-testid="vibration-confirm-long"]').trigger('click')
    expect(wrapper.get('[data-testid="vibration-progress"]').text()).toContain('2 of 2')
    expect(wrapper.get('[data-testid="pass-button"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-testid="vibration-done"]').exists()).toBe(true)
  })

  it('counts the same pattern once', async () => {
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="vibration-play-short"]').trigger('click')
    await wrapper.get('[data-testid="vibration-confirm-short"]').trigger('click')
    await wrapper.get('[data-testid="vibration-confirm-short"]').trigger('click')
    expect(wrapper.get('[data-testid="vibration-progress"]').text()).toContain('1 of 2')
    expect(wrapper.get('[data-testid="pass-button"]').attributes('disabled')).toBeDefined()
  })

  it('publishes the confirmed count as a metric and in the details', async () => {
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="vibration-play-heartbeat"]').trigger('click')
    await wrapper.get('[data-testid="vibration-confirm-heartbeat"]').trigger('click')
    // The metric is on screen before the verdict exists.
    expect(wrapper.get('.tl__reading-value').text()).toContain('1')

    // Details are written with the verdict, so pass first.
    await wrapper.get('[data-testid="vibration-play-sos"]').trigger('click')
    await wrapper.get('[data-testid="vibration-confirm-sos"]').trigger('click')
    await wrapper.get('[data-testid="pass-button"]').trigger('click')
    const stored = getResult('vibration')
    expect(stored?.details?.confirmed).toBe('heartbeat,sos')
    expect(stored?.details?.confirmedCount).toBe(2)
    expect(JSON.stringify(stored?.details)).not.toMatch(/model|serial|device/i)
  })

  it('reports a refused vibration without breaking the test', async () => {
    vibrate.mockReturnValue(false)
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="vibration-play-long"]').trigger('click')
    expect(wrapper.find('[data-testid="vibration-no-effect"]').exists()).toBe(true)
    // The motor refused, so there is nothing to confirm.
    expect(wrapper.find('[data-testid="vibration-confirm-long"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="vibration-progress"]').text()).toContain('0 of 2')
  })

  it('stops the motor when the tester leaves', async () => {
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="vibration-play-sos"]').trigger('click')
    vibrate.mockClear()
    wrapper.unmount()
    expect(vibrate).toHaveBeenCalledWith(0)
  })
})
