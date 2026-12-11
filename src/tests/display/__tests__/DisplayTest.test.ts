import { flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import { getResult, reset } from '@/core/results'
import DisplayTest from '../DisplayTest.vue'

// These specs drive real timers and rAF; on a loaded host the default 5 s wall
// clock expires first (TestTimeoutError, not a bad assertion). No assertion is
// relaxed by this.
vi.setConfig({ testTimeout: 30_000 })

describe('DisplayTest', () => {
  it('enables the pass button on mount with no action, and keeps metrics gated on evidence', async () => {
    reset()
    const wrapper = mountWithPlugins(DisplayTest)
    await flushPromises()

    const metrics = getResult('display')?.metrics ?? []
    expect(metrics.map((m) => m.key)).toEqual(
      expect.arrayContaining([
        'refreshHz',
        'nearestRefresh',
        'deadPixelDefects',
        'gamut',
        'resolution',
      ]),
    )
    expect(metrics.every((m) => m.labelKey.startsWith('tests.display.metrics.'))).toBe(true)

    // D1: Pass needs no action at all — the button is enabled on load.
    const passButton = wrapper.find('[data-testid="pass-button"]')
    expect(passButton.attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })

  // D7: the idle preview stage is gone; the sub-tests are the main stage.
  it('renders the sub-test tabs inside the main stage with no preview chips', async () => {
    reset()
    const wrapper = mountWithPlugins(DisplayTest)
    await flushPromises()

    expect(wrapper.find('.tl__stage-body .display .tabwrap').exists()).toBe(true)
    expect(wrapper.findAll('.tl__stage-body [role="tab"]')).toHaveLength(6)
    expect(wrapper.find('[data-testid="preview-motion"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="preview-motion-hidden"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="display-refresh-chip"]').exists()).toBe(false)
    expect(wrapper.find('.stage__readout').exists()).toBe(false)

    // The readings are dashes before any run, and the metrics stay neutral.
    const metrics = getResult('display')?.metrics ?? []
    for (const key of ['deadPixelDefects', 'uniformityDefects', 'bandingVisible']) {
      const metric = metrics.find((m) => m.key === key)
      expect(metric?.value, key).toBeNull()
      expect(metric?.tone, key).toBe('neutral')
    }
    wrapper.unmount()
  })

  it('reports real defect readings once a visual sub-test has run', async () => {
    reset()
    const wrapper = mountWithPlugins(DisplayTest)
    await flushPromises()
    await wrapper.findAll('[role="tab"]')[0]!.trigger('click')
    await wrapper.find('[data-testid="runner-start"]').trigger('click')

    // The pass has run, so a clean count is now a real (neutral) result.
    const metrics = getResult('display')?.metrics ?? []
    const dead = metrics.find((m) => m.key === 'deadPixelDefects')
    expect(dead?.value).toBe(0)
    expect(dead?.tone).toBe('neutral')
    wrapper.unmount()
  })

  it('shows the photosensitivity gate before the first fullscreen run', async () => {
    reset()
    const wrapper = mountWithPlugins(DisplayTest)
    await flushPromises()
    expect(wrapper.find('[data-testid="photosensitivity-warning"]').exists()).toBe(true)

    await wrapper.find('[data-testid="ack-warning"]').trigger('click')
    expect(wrapper.find('[data-testid="photosensitivity-warning"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('switches sub-test tabs and shows the matching panel', async () => {
    reset()
    const wrapper = mountWithPlugins(DisplayTest)
    await flushPromises()

    const tabs = wrapper.findAll('[role="tab"]')
    expect(tabs).toHaveLength(6)
    await tabs[4]!.trigger('click')
    expect(wrapper.find('[data-testid="refresh-start"]').exists()).toBe(true)
    wrapper.unmount()
  })

  // D1: Pass is enabled from load with no action; only a marked defect
  // disables it (Fail is the honest verdict then), and a clean run has it
  // enabled again.
  it('enables Pass with no action and disables it while a defect is marked', async () => {
    reset()
    const wrapper = mountWithPlugins(DisplayTest)
    await flushPromises()

    const passDisabled = (w: typeof wrapper): boolean =>
      (w.find('[data-testid="pass-button"]').element as HTMLButtonElement).disabled
    expect(passDisabled(wrapper), 'enabled-on-mount').toBe(false)

    // Mark a defect in the dead-pixel runner: Pass must go dark, and the
    // suggestion becomes an honest fail.
    await wrapper.findAll('[role="tab"]')[0]!.trigger('click')
    await wrapper.find('[data-testid="runner-start"]').trigger('click')
    await wrapper.find('[data-testid="runner-mark"]').trigger('click')
    expect(passDisabled(wrapper), 'disabled-after-defect').toBe(true)
    expect(getResult('display')?.suggestion?.verdict).toBe('fail')
    wrapper.unmount()

    // A run with nothing marked leaves Pass enabled.
    reset()
    const clean = mountWithPlugins(DisplayTest)
    await flushPromises()
    await clean.find('[data-testid="runner-start"]').trigger('click')
    expect(passDisabled(clean), 'enabled-when-nothing-marked').toBe(false)
    clean.unmount()
  })

  // A8: the clean-display suggestion is gated on the runs, not on the tabs
  // having been opened.
  it('withholds the clean-display suggestion until the runs, not the tabs', async () => {
    reset()
    const wrapper = mountWithPlugins(DisplayTest)
    await flushPromises()

    // Open every visual tab in turn: still no evidence.
    for (const index of [0, 1, 2]) {
      await wrapper.findAll('[role="tab"]')[index]!.trigger('click')
    }
    expect(getResult('display')?.suggestion ?? null).toBeNull()

    // Run the three passes.
    for (const index of [0, 1, 2]) {
      await wrapper.findAll('[role="tab"]')[index]!.trigger('click')
      await wrapper.find('[data-testid="runner-start"]').trigger('click')
    }
    expect(getResult('display')?.suggestion ?? null).toBeNull()

    // Complete the refresh measurement: the suggestion can now fire.
    await wrapper.findAll('[role="tab"]')[4]!.trigger('click')
    let pending: FrameRequestCallback | null = null
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      pending = cb
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)
    const panel = wrapper.findComponent({ name: 'RefreshRatePanel' })
    const exposed = panel.vm as unknown as { start: () => void }
    exposed.start()
    let t = 0
    for (let i = 0; i < 400 && pending; i += 1) {
      const cb = pending as unknown as FrameRequestCallback
      pending = null
      t += 16.7
      cb(t)
      await Promise.resolve()
    }
    await flushPromises()

    expect(getResult('display')?.suggestion?.verdict).toBe('pass')
    wrapper.unmount()
  })

  // 0 defects by default is not evidence: without running the three visual
  // sub-tests in the fullscreen runner the suggestion must stay null.
  it('withholds the pass suggestion until the visual sub-tests have run', async () => {
    reset()
    const wrapper = mountWithPlugins(DisplayTest)
    await flushPromises()
    expect(getResult('display')?.suggestion ?? null).toBeNull()
    wrapper.unmount()
  })

  it('offers a pass suggestion once refresh and capabilities are known', async () => {
    reset()
    const wrapper = mountWithPlugins(DisplayTest)
    await flushPromises()

    // Run dead pixels, uniformity and gradients in the fullscreen runner.
    for (const index of [0, 1, 2]) {
      await wrapper.findAll('[role="tab"]')[index]!.trigger('click')
      await wrapper.find('[data-testid="runner-start"]').trigger('click')
    }
    expect(getResult('display')?.suggestion ?? null).toBeNull()

    // A completed refresh measurement is the last missing ingredient. Drive
    // the rAF queue by hand so the 5 s window elapses in rAF time (happy-dom
    // never advances it on its own).
    await wrapper.findAll('[role="tab"]')[4]!.trigger('click')
    let pending: FrameRequestCallback | null = null
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      pending = cb
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)

    const panel = wrapper.findComponent({ name: 'RefreshRatePanel' })
    const exposed = panel.vm as unknown as { start: () => void }
    expect(typeof exposed.start).toBe('function')
    exposed.start()
    let t = 0
    for (let i = 0; i < 400 && pending; i += 1) {
      const cb = pending as unknown as FrameRequestCallback
      pending = null
      t += 16.7
      cb(t)
      await Promise.resolve()
    }
    await flushPromises()

    const result = getResult('display')
    expect(result?.suggestion?.verdict).toBe('pass')
    expect(result?.suggestion?.reasonKey).toBe('tests.display.suggestClean')
    wrapper.unmount()
  })

  // D1: the Readings row printed the raw devicePixelRatio, so a phone showed
  // "Resolution 412×915 @2.5999999046325684x".
  it('formats the resolution reading with a short DPR', async () => {
    reset()
    Object.defineProperty(window, 'devicePixelRatio', {
      value: 2.5999999046325684,
      configurable: true,
    })
    const wrapper = mountWithPlugins(DisplayTest)
    await flushPromises()

    const text = wrapper.text()
    expect(text).toContain('@2.6x')
    expect(text).not.toContain('2.5999999046325684')
    wrapper.unmount()
  })
})
