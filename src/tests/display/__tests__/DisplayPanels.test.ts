import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import DeadPixelsPanel from '../DeadPixelsPanel.vue'
import UniformityPanel from '../UniformityPanel.vue'
import GradientPanel from '../GradientPanel.vue'
import RefreshRatePanel from '../RefreshRatePanel.vue'
import FullscreenRunner from '../FullscreenRunner.vue'
import { useDeviceProfile } from '@/ui/shell/useDeviceProfile'
import { useFullscreen } from '../useFullscreen'

// The refresh-rate spec drives a real 5 s rAF window; on a loaded host the
// default 5 s test timeout expires first. No assertion is relaxed by this.
vi.setConfig({ testTimeout: 30_000 })

afterEach(() => {
  vi.restoreAllMocks()
})

describe('FullscreenRunner', () => {
  it('steps forward and wraps with the arrow keys', async () => {
    const wrapper = mountWithPlugins(FullscreenRunner, {
      props: {
        screens: [
          { name: 'black', value: '#000000' },
          { name: 'white', value: '#ffffff' },
        ],
      },
    })
    const stage = wrapper.find('[data-testid="runner-stage"]')
    expect(wrapper.find('[data-testid="runner-progress"]').text()).toContain('Screen 1 of 2')

    await stage.trigger('click')
    expect(wrapper.find('[data-testid="runner-progress"]').text()).toContain('Screen 2 of 2')

    await stage.trigger('click')
    expect(wrapper.find('[data-testid="runner-progress"]').text()).toContain('Screen 1 of 2')
    wrapper.unmount()
  })

  it('marks the current screen as a defect', async () => {
    const wrapper = mountWithPlugins(FullscreenRunner, {
      props: { screens: [{ name: 'black', value: '#000000' }] },
    })
    await wrapper.find('[data-testid="runner-mark"]').trigger('click')
    expect(wrapper.find('[data-testid="runner-progress"]').text()).toContain('Screen 1 of 1')
    expect(wrapper.emitted('defect')).toBeTruthy()
    wrapper.unmount()
  })

  // D3: one toolbar, title-case buttons that name their key, no dev-panel
  // duplicate of the screen count and no lowercase button labels.
  it('renders one clean toolbar with title-case actions and a defect count', async () => {
    const wrapper = mountWithPlugins(FullscreenRunner, {
      props: { screens: [{ name: 'Black', value: '#000000' }] },
    })
    const hud = wrapper.get('[data-testid="runner-hud"]').text()
    expect(hud).toContain('Screen 1 of 1')
    expect(hud).toContain('Black')
    expect(hud).toContain('Mark defect')
    expect(hud).toContain('(D)')
    expect(hud).toContain('Exit')
    expect(hud).toContain('(Esc)')
    expect(hud).toContain('Defects marked: 0')
    expect(hud).not.toContain('Screens:')
    wrapper.unmount()
  })

  // The start button sits in normal flow above the stage (never under the
  // HUD's defect bar), and the screen count appears exactly once — on the HUD
  // pill. The gate itself no longer repeats it.
  it('shows the screen count once, on the HUD pill, not on the gate', () => {
    const wrapper = mountWithPlugins(FullscreenRunner, {
      props: { screens: [{ name: 'Black', value: '#000000' }] },
    })
    const gate = wrapper.get('.runner__gate')
    expect(gate.text()).not.toContain('Screen 1 of 1')
    expect(wrapper.text().match(/Black/g)).toHaveLength(1)
    expect(wrapper.text().match(/Screen 1 of 1/g)).toHaveLength(1)
    expect(wrapper.get('[data-testid="runner-progress"]').text()).toContain('Black')
    // The start button is a flow child of the gate, not an overlay.
    expect(gate.find('[data-testid="runner-start"]').exists()).toBe(true)
    expect(wrapper.get('.runner__hud').classes()).toContain('runner__hud--preview')
    // The preview is low-emphasis by colour, never by opacity (opacity
    // composited the label into the fullscreen colour and failed axe).
    expect(wrapper.get('.runner__hud').attributes('style') ?? '').not.toContain('opacity')
    wrapper.unmount()
  })

  // A9: the runner binds window keydown for its whole lifetime, so 'd' in any
  // control on the dead-pixel tab marked a defect and preventDefault broke
  // normal typing. Before the overlay is up the page keeps its keyboard.
  it('marks nothing on keydown while the runner is inactive', async () => {
    const wrapper = mountWithPlugins(FullscreenRunner, {
      props: { screens: [{ name: 'Black', value: '#000000' }] },
    })
    const event = new KeyboardEvent('keydown', { key: 'd', cancelable: true })
    window.dispatchEvent(event)
    await flushPromises()

    expect(wrapper.emitted('defect')).toBeUndefined()
    expect(event.defaultPrevented).toBe(false)
    expect((wrapper.vm as unknown as { defects: string[] }).defects).toEqual([])
    wrapper.unmount()
  })

  // A9: while the overlay is up the keys belong to the runner — except in a
  // field, where 'd' is typing.
  it('ignores keydown from form fields while the runner is up', async () => {
    const element = document.createElement('div')
    Object.defineProperty(element, 'requestFullscreen', {
      configurable: true,
      value: vi.fn().mockResolvedValue(undefined),
    })
    const wrapper = mountWithPlugins(FullscreenRunner, {
      props: { screens: [{ name: 'Black', value: '#000000' }] },
      attachTo: element,
    })
    const runner = wrapper.vm as unknown as { start: () => Promise<void> }
    await runner.start()
    await flushPromises()

    const input = document.createElement('input')
    document.body.appendChild(input)
    // Dispatched on window with the input as target: that is what a real
    // keystroke inside the field looks like to a window-level listener.
    const event = new KeyboardEvent('keydown', { key: 'd', bubbles: true, cancelable: true })
    Object.defineProperty(event, 'target', { value: input })
    window.dispatchEvent(event)
    await flushPromises()

    expect(wrapper.emitted('defect')).toBeUndefined()
    expect(event.defaultPrevented).toBe(false)
    expect((wrapper.vm as unknown as { defects: string[] }).defects).toEqual([])
    input.remove()
    wrapper.unmount()
  })

  // A9: with the overlay up and a non-field target, 'd' is the mark shortcut.
  it('marks a defect on keydown while the runner is up', async () => {
    const element = document.createElement('div')
    Object.defineProperty(element, 'requestFullscreen', {
      configurable: true,
      value: vi.fn().mockResolvedValue(undefined),
    })
    const wrapper = mountWithPlugins(FullscreenRunner, {
      props: { screens: [{ name: 'Black', value: '#000000' }] },
      attachTo: element,
    })
    const runner = wrapper.vm as unknown as { start: () => Promise<void> }
    await runner.start()
    await flushPromises()

    const event = new KeyboardEvent('keydown', { key: 'd', cancelable: true })
    window.dispatchEvent(event)
    await flushPromises()

    expect(wrapper.emitted('defect')).toBeTruthy()
    expect(event.defaultPrevented).toBe(true)
    wrapper.unmount()
  })

  it('reports a refused fullscreen on desktop and keeps the preview working', async () => {
    // Desktop: an iframe without allowfullscreen, or a denied request, must not
    // cover the page with an overlay. The note comes back and the gate stays.
    const element = document.createElement('div')
    Object.defineProperty(element, 'requestFullscreen', {
      configurable: true,
      value: vi.fn().mockRejectedValue(new Error('nope')),
    })
    const wrapper = mountWithPlugins(FullscreenRunner, {
      props: { screens: [{ name: 'black', value: '#000000' }] },
      attachTo: element,
    })
    const runner = wrapper.vm as unknown as { start: () => Promise<void> }
    await runner.start()
    await flushPromises()
    expect(wrapper.find('[data-testid="runner-unavailable"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="runner-bars"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="runner-stage"]').classes()).not.toContain(
      'runner__stage--full',
    )
    wrapper.unmount()
  })

  it('reports unavailable when there is no element to promote', async () => {
    // The composable is the unit that decides: no target means no fullscreen.
    const target = ref<HTMLElement | null>(null)
    const { unavailable, request } = useFullscreen(target)
    await request()
    expect(unavailable.value).toBe(true)
  })

  // The grid is a uniformity aid; on a dead-pixel screen a grey line is exactly
  // where a dead pixel hides, so the panel's :grid="false" must reach the DOM.
  it('renders no grid when the panel turns it off', async () => {
    const wrapper = mountWithPlugins(FullscreenRunner, {
      props: { screens: [{ name: 'black', value: '#000000' }], grid: false },
    })
    await wrapper.find('[data-testid="runner-start"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('.runner__grid').exists()).toBe(false)
    wrapper.unmount()
  })

  it('renders the grid when the panel asks for it, and follows a change', async () => {
    const wrapper = mountWithPlugins(FullscreenRunner, {
      props: { screens: [{ name: 'gray50', value: '#808080' }], grid: true },
    })
    await wrapper.find('[data-testid="runner-start"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('.runner__grid').exists()).toBe(true)
    await wrapper.setProps({ grid: false })
    await flushPromises()
    expect(wrapper.find('.runner__grid').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe('DeadPixelsPanel', () => {
  // F2: the colour names come from the locale files, so "black" reads "Black".
  it('renders capitalised colour names from the locale', () => {
    const wrapper = mountWithPlugins(DeadPixelsPanel)
    const screens = wrapper.findComponent(FullscreenRunner).props('screens') as readonly {
      name: string
    }[]
    expect(screens.map((s) => s.name)).toContain('Black')
    wrapper.unmount()
  })

  it('emits the number of marked defect screens', async () => {
    const wrapper = mountWithPlugins(DeadPixelsPanel)
    const runner = wrapper.findComponent(FullscreenRunner)
    ;(runner.vm as unknown as { mark: () => void }).mark()
    await flushPromises()
    expect(wrapper.emitted('update:defects')?.[0]).toEqual([1])
    wrapper.unmount()
  })
})

describe('UniformityPanel', () => {
  it('toggles the zone grid', async () => {
    const wrapper = mountWithPlugins(UniformityPanel)
    await wrapper.find('[role="switch"]').trigger('click')
    expect(wrapper.findComponent(FullscreenRunner).props('grid')).toBe(true)
    wrapper.unmount()
  })
})

describe('GradientPanel', () => {
  it('emits banding when the runner marks a defect', async () => {
    const wrapper = mountWithPlugins(GradientPanel)
    const runner = wrapper.findComponent(FullscreenRunner)
    ;(runner.vm as unknown as { mark: () => void }).mark()
    await flushPromises()
    expect(wrapper.emitted('update:banding')?.[0]).toEqual([true])
    wrapper.unmount()
  })

  it('renders the stepped ramp alongside the smooth ones', () => {
    const wrapper = mountWithPlugins(GradientPanel)
    expect(wrapper.findAll('.ramps__item')).toHaveLength(5)
    wrapper.unmount()
  })
})

describe('RefreshRatePanel', () => {
  it('measures with requestAnimationFrame and emits an estimate', async () => {
    // Drive the rAF queue by hand: happy-dom's clock does not advance the
    // 5 s measurement window, so a wall-clock wait would never finish.
    let pending: FrameRequestCallback | null = null
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      pending = cb
      return 1
    })
    const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)

    const wrapper = mountWithPlugins(RefreshRatePanel)
    await wrapper.find('[data-testid="refresh-start"]').trigger('click')

    let t = 0
    for (let i = 0; i < 400 && pending; i += 1) {
      const cb = pending as unknown as FrameRequestCallback
      pending = null
      t += 16.7
      cb(t)
      await Promise.resolve()
    }

    const refresh = wrapper.emitted('update:refresh')
    expect(refresh).toBeTruthy()
    expect(wrapper.emitted('update:jitter')).toBeTruthy()
    expect(cancel).toHaveBeenCalled()
    raf.mockRestore()
    wrapper.unmount()
  })

  it('cancels the animation frame on unmount', async () => {
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame')
    vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(7)
    const wrapper = mountWithPlugins(RefreshRatePanel)
    await wrapper.find('[data-testid="refresh-start"]').trigger('click')
    wrapper.unmount()
    expect(cancelSpy).toHaveBeenCalled()
  })

  it('hides the motion test when reduced motion is on', () => {
    const original = window.matchMedia
    window.matchMedia = ((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia
    try {
      const wrapper = mountWithPlugins(RefreshRatePanel)
      expect(wrapper.find('[data-testid="motion-hidden"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="motion-test"]').exists()).toBe(false)
      wrapper.unmount()
    } finally {
      window.matchMedia = original
    }
  })

  // D2: the phone/tablet runner is driven by touch — tap steps, swipe moves, a
  // long press or the big Mark button marks, the ✕ exits, and there are no keys.
})

describe('FullscreenRunner on a phone', () => {
  const screens = [
    { name: 'black', value: '#000000' },
    { name: 'white', value: '#ffffff' },
    { name: 'red', value: '#ff0000' },
  ]

  function mountPhone() {
    useDeviceProfile().setProfile('phone')
    return mountWithPlugins(FullscreenRunner, { props: { screens } })
  }

  it('hides the keyboard hints and shows the touch hint', async () => {
    const wrapper = mountPhone()
    expect(wrapper.find('.runner__keys').exists()).toBe(false)
    expect(wrapper.find('[data-testid="runner-hud"]').text()).toContain('Tap to step')
    wrapper.unmount()
  })

  it('advances on a tap', async () => {
    const wrapper = mountPhone()
    await wrapper.find('[data-testid="runner-start"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="runner-stage"]').trigger('click')
    expect(wrapper.find('[data-testid="runner-progress"]').text()).toContain('Screen 2 of 3')
    wrapper.unmount()
  })

  it('advances on a swipe left and goes back on a swipe right', async () => {
    const wrapper = mountPhone()
    await wrapper.find('[data-testid="runner-start"]').trigger('click')
    await flushPromises()
    const stage = wrapper.find('[data-testid="runner-stage"]')
    await stage.trigger('pointerdown', { clientX: 300, clientY: 400, isPrimary: true })
    await stage.trigger('pointerup', { clientX: 100, clientY: 400, isPrimary: true })
    expect(wrapper.find('[data-testid="runner-progress"]').text()).toContain('Screen 2 of 3')
    await stage.trigger('pointerdown', { clientX: 100, clientY: 400, isPrimary: true })
    await stage.trigger('pointerup', { clientX: 300, clientY: 400, isPrimary: true })
    expect(wrapper.find('[data-testid="runner-progress"]').text()).toContain('Screen 1 of 3')
    wrapper.unmount()
  })

  it('marks a defect on a long press without also stepping', async () => {
    vi.useFakeTimers()
    const wrapper = mountPhone()
    await wrapper.find('[data-testid="runner-start"]').trigger('click')
    await flushPromises()
    const stage = wrapper.find('[data-testid="runner-stage"]')
    await stage.trigger('pointerdown', { clientX: 200, clientY: 400, isPrimary: true })
    await vi.advanceTimersByTimeAsync(600)
    await stage.trigger('pointerup', { clientX: 200, clientY: 400, isPrimary: true })
    const text = wrapper.find('[data-testid="runner-hud"]').text()
    expect(text).toContain('Defects marked: 1')
    // the long press must not also have stepped
    expect(wrapper.find('[data-testid="runner-progress"]').text()).toContain('Screen 1 of 3')
    vi.useRealTimers()
    wrapper.unmount()
  })

  it('shows a big Mark button and a ✕ exit', async () => {
    const wrapper = mountPhone()
    expect(wrapper.find('.runner__mark--big').exists()).toBe(true)
    expect(wrapper.find('[data-testid="runner-exit"] .runner__exit-glyph').text()).toBe('✕')
    wrapper.unmount()
  })

  it('keeps the keyboard shortcuts on desktop', async () => {
    useDeviceProfile().setProfile('desktop')
    const wrapper = mountWithPlugins(FullscreenRunner, { props: { screens } })
    expect(wrapper.find('.runner__keys').exists()).toBe(true)
    expect(wrapper.find('.runner__mark--big').exists()).toBe(false)
    wrapper.unmount()
  })

  it('falls back to the overlay when the browser refuses fullscreen', async () => {
    // A phone has no element fullscreen (iPhone Safari): the fixed overlay takes
    // over and says how to hide the browser bars.
    const element = document.createElement('div')
    Object.defineProperty(element, 'requestFullscreen', {
      configurable: true,
      value: vi.fn().mockRejectedValue(new Error('nope')),
    })
    useDeviceProfile().setProfile('phone')
    const wrapper = mountWithPlugins(FullscreenRunner, {
      props: { screens },
      attachTo: element,
    })
    const runner = wrapper.vm as unknown as { start: () => Promise<void> }
    await runner.start()
    await flushPromises()
    expect(wrapper.find('[data-testid="runner-bars"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="runner-unavailable"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('cancels the long press once the finger moves', async () => {
    vi.useFakeTimers()
    const wrapper = mountPhone()
    await wrapper.find('[data-testid="runner-start"]').trigger('click')
    await flushPromises()
    const stage = wrapper.find('[data-testid="runner-stage"]')
    await stage.trigger('pointerdown', { clientX: 200, clientY: 400, isPrimary: true })
    // a slow swipe: the finger travels before the hold threshold
    await stage.trigger('pointermove', { clientX: 260, clientY: 400, isPrimary: true })
    await vi.advanceTimersByTimeAsync(700)
    await stage.trigger('pointerup', { clientX: 120, clientY: 400, isPrimary: true })
    const text = wrapper.find('[data-testid="runner-hud"]').text()
    expect(text).toContain('Defects marked: 0')
    expect(wrapper.find('[data-testid="runner-progress"]').text()).toContain('Screen 2 of 3')
    vi.useRealTimers()
    wrapper.unmount()
  })

  it('suppresses the browser context menu on a long press', async () => {
    const wrapper = mountPhone()
    const event = new MouseEvent('contextmenu', { cancelable: true })
    wrapper.find('[data-testid="runner-stage"]').element.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    wrapper.unmount()
  })

  it('steps exactly once for a swipe: the trailing click must not step again', async () => {
    // A real swipe fires pointerdown → pointermove → pointerup → click. The
    // pointerup already stepped; the click that follows must be swallowed, or
    // every swipe advances two screens.
    const wrapper = mountPhone()
    await wrapper.find('[data-testid="runner-start"]').trigger('click')
    await flushPromises()
    const stage = wrapper.find('[data-testid="runner-stage"]')
    await stage.trigger('pointerdown', { clientX: 300, clientY: 400, isPrimary: true })
    await stage.trigger('pointerup', { clientX: 100, clientY: 400, isPrimary: true })
    await stage.trigger('click')
    expect(wrapper.find('[data-testid="runner-progress"]').text()).toContain('Screen 2 of 3')
    wrapper.unmount()
  })

  it('a second finger does not become a long press on a screen it never held', async () => {
    // Two fingers down: the second pointerdown must not arm a mark timer keyed
    // to the first finger's position, or lifting fingers marks defects on
    // screens nobody held. The primary finger is still held when the second
    // lifts, so the long press legitimately fires for it — what must not
    // happen is the second finger's own gesture arming or re-arming the timer.
    vi.useFakeTimers()
    const wrapper = mountPhone()
    await wrapper.find('[data-testid="runner-start"]').trigger('click')
    await flushPromises()
    const stage = wrapper.find('[data-testid="runner-stage"]')
    await stage.trigger('pointerdown', {
      clientX: 200,
      clientY: 400,
      pointerId: 11,
      isPrimary: true,
    })
    await stage.trigger('pointerdown', { clientX: 300, clientY: 400, pointerId: 12 })
    await stage.trigger('pointerup', { clientX: 300, clientY: 400 })
    await vi.advanceTimersByTimeAsync(700)
    // The primary finger held still past LONG_PRESS_MS: exactly one mark.
    expect(wrapper.find('[data-testid="runner-hud"]').text()).toContain('Defects marked: 1')
    await stage.trigger('pointerup', { clientX: 200, clientY: 400, pointerId: 11, isPrimary: true })
    vi.useRealTimers()
    wrapper.unmount()
  })

  it('a second finger alone never arms the long-press mark', async () => {
    // No primary pointer ever went down on the stage (only a secondary finger
    // was dispatched): no hold can be recognised, so nothing marks.
    vi.useFakeTimers()
    const wrapper = mountPhone()
    await wrapper.find('[data-testid="runner-start"]').trigger('click')
    await flushPromises()
    const stage = wrapper.find('[data-testid="runner-stage"]')
    await stage.trigger('pointerdown', { clientX: 300, clientY: 400, pointerId: 12 })
    await vi.advanceTimersByTimeAsync(700)
    expect(wrapper.find('[data-testid="runner-hud"]').text()).toContain('Defects marked: 0')
    vi.useRealTimers()
    wrapper.unmount()
  })
})
