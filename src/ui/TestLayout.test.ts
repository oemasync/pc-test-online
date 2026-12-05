import { mount, flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import TestLayout from '@/ui/TestLayout.vue'
import { getResult, getStatus, reset, setLive } from '@/core/results'
import { i18n } from '@/i18n'
import { createMemoryHistory, createRouter, RouterLink } from 'vue-router'
import { useGuided } from '@/ui/shell/useGuided'

describe('TestLayout', () => {
  it('clicking Pass updates the store with details', async () => {
    reset()
    const wrapper = mount(TestLayout, {
      props: { testId: 'keyboard', title: 'Keyboard', details: { keys: 3 }, canPass: true },
      global: { plugins: [i18n] },
    })
    const passBtn = wrapper.find('[data-testid="pass-button"]')
    await passBtn?.trigger('click')
    expect(getStatus('keyboard')).toBe('passed')
  })

  it('Pass is disabled when canPass false', async () => {
    reset()
    const wrapper = mount(TestLayout, {
      props: { testId: 'keyboard', title: 'Keyboard', canPass: false },
      global: { plugins: [i18n] },
    })
    const passBtn = wrapper.find('[data-testid="pass-button"]')
    expect(passBtn?.attributes('disabled')).toBeDefined()
  })

  it('Fail shows textarea and records note', async () => {
    reset()
    const wrapper = mount(TestLayout, {
      props: { testId: 'keyboard', title: 'Keyboard', details: { keys: 1 } },
      global: { plugins: [i18n] },
    })
    const failBtn = wrapper.find('[data-testid="fail-button"]')
    await failBtn?.trigger('click')
    const textarea = wrapper.find('textarea')
    expect(textarea.exists()).toBe(true)
    await textarea.setValue('broken')
    const confirm = wrapper.find('[data-testid="fail-confirm-button"]')
    await confirm?.trigger('click')
    expect(getStatus('keyboard')).toBe('failed')
  })

  it('Skip records skipped', async () => {
    reset()
    const wrapper = mount(TestLayout, {
      props: { testId: 'keyboard', title: 'Keyboard' },
      global: { plugins: [i18n] },
    })
    const skipBtn = wrapper.find('[data-testid="skip-button"]')
    await skipBtn?.trigger('click')
    expect(getStatus('keyboard')).toBe('skipped')
  })

  it('renders the #metrics slot once and never a second metric grid from the prop', async () => {
    reset()
    const wrapper = mount(TestLayout, {
      props: {
        testId: 'keyboard',
        title: 'Keyboard',
        metrics: [
          { key: 'a', labelKey: 'tests.keyboard.title', value: 1 },
          { key: 'b', labelKey: 'tests.keyboard.title', value: true },
        ],
      },
      slots: { metrics: '<div class="probe-metrics">readings</div>' },
      global: { plugins: [i18n] },
    })
    // the main column shows the slot only
    expect(wrapper.findAll('.tl__metrics')).toHaveLength(1)
    expect(wrapper.findAll('.probe-metrics')).toHaveLength(1)
    // no KitMetric tiles are generated from the prop (they printed raw true/false)
    expect(wrapper.findAll('.kit-metric')).toHaveLength(0)
    // the Readings panel still renders every metric
    expect(wrapper.findAll('.tl__reading')).toHaveLength(2)
  })

  it('omits the main-column metrics panel when there is no #metrics slot', async () => {
    reset()
    const wrapper = mount(TestLayout, {
      props: {
        testId: 'keyboard',
        title: 'Keyboard',
        metrics: [{ key: 'a', labelKey: 'tests.keyboard.title', value: 1 }],
      },
      global: { plugins: [i18n] },
    })
    expect(wrapper.find('.tl__metrics').exists()).toBe(false)
    expect(wrapper.findAll('.tl__reading')).toHaveLength(1)
  })

  it('Retest calls start', async () => {
    reset()
    const wrapper = mount(TestLayout, {
      props: { testId: 'keyboard', title: 'Keyboard' },
      global: { plugins: [i18n] },
    })
    const retryBtn = wrapper.find('[data-testid="retest-button"]')
    await retryBtn?.trigger('click')
    expect(getStatus('keyboard')).toBe('running')
  })

  it('the fail-note panel closes on Escape and returns focus to the Fail button', async () => {
    reset()
    const wrapper = mount(TestLayout, {
      props: { testId: 'keyboard', title: 'Keyboard' },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })
    const failBtn = wrapper.find('[data-testid="fail-button"]')
    await failBtn.trigger('click')
    const panel = wrapper.find('[data-testid="fail-panel"]')
    expect(panel.exists()).toBe(true)
    await panel.trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('[data-testid="fail-panel"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows a neutral Idle badge until the module reports live data (U2)', async () => {
    reset()
    // a fresh id: other tests in this file start 'keyboard', which would make
    // setLive() a no-op for the pending→running transition.
    const id = 'sensors'
    const wrapper = mount(TestLayout, {
      // metrics are required for the Readings section (and its head) to render
      props: {
        testId: id,
        title: 'Sensors',
        metrics: [{ key: 'sample', labelKey: 'testLayout.readings', value: 1 }],
      },
      global: { plugins: [i18n] },
    })
    expect(wrapper.find('[data-testid="live-badge"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="idle-badge"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="readings-idle"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="readings-live"]').exists()).toBe(false)
    // the stage header no longer repeats the page H1
    expect(wrapper.find('.tl__stage-head').text()).not.toContain('Sensors')
    setLive(id, true)
    await flushPromises()
    expect(wrapper.find('[data-testid="live-badge"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="readings-live"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="idle-badge"]').exists()).toBe(false)
    setLive(id, false)
    await flushPromises()
    expect(wrapper.find('[data-testid="idle-badge"]').exists()).toBe(true)
  })

  it('wraps the help slot in the standard callout (U6)', () => {
    reset()
    const wrapper = mount(TestLayout, {
      props: { testId: 'keyboard', title: 'Keyboard' },
      slots: { help: '<p class="probe-help">note</p>' },
      global: { plugins: [i18n] },
    })
    const callout = wrapper.find('.tl__help')
    expect(callout.exists()).toBe(true)
    expect(callout.classes()).toContain('kit-callout')
    expect(wrapper.find('.probe-help').exists()).toBe(true)
  })

  it('does not render the help callout without a help slot (U6)', () => {
    reset()
    const wrapper = mount(TestLayout, {
      props: { testId: 'keyboard', title: 'Keyboard' },
      global: { plugins: [i18n] },
    })
    expect(wrapper.find('.tl__help').exists()).toBe(false)
  })

  it('TestLayout is the single writer of the metrics prop (V5)', async () => {
    reset()
    const wrapper = mount(TestLayout, {
      props: {
        testId: 'keyboard',
        title: 'Keyboard',
        metrics: [{ key: 'a', labelKey: 'tests.keyboard.title', value: 1 }],
      },
      global: { plugins: [i18n] },
    })
    // the immediate watcher already stored the prop's metrics
    expect(getResult('keyboard')?.metrics?.map((m) => m.key)).toEqual(['a'])
    await wrapper.setProps({ metrics: [{ key: 'a', labelKey: 'tests.keyboard.title', value: 2 }] })
    expect(getResult('keyboard')?.metrics?.[0]?.value).toBe(2)
  })

  // V1: every verdict (Pass, Fail, Skip) advances the tester to the next test
  // in rail order whether or not guided mode is on, or to the report after the
  // last one. Retest never advances; manual navigation cancels a pending advance.
  describe('advance on a verdict (V1)', () => {
    async function mountAt(id: string) {
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          { path: '/', component: { template: '<div />' } },
          { path: '/test/:id', component: { template: '<div />' } },
          { path: '/report', component: { template: '<div />' } },
        ],
      })
      await router.push(`/test/${id}`)
      await router.isReady()
      const push = vi.spyOn(router, 'push')
      const wrapper = mount(TestLayout, {
        props: { testId: id, title: id, canPass: true },
        global: { plugins: [i18n, router], stubs: { RouterLink } },
      })
      return { wrapper, router, push }
    }

    it('advances with guided mode OFF', async () => {
      vi.useFakeTimers()
      try {
        reset()
        const guided = useGuided()
        guided.stop()
        const { wrapper, push } = await mountAt('keyboard')
        await flushPromises()
        await wrapper.find('[data-testid="pass-button"]').trigger('click')
        await flushPromises()
        vi.advanceTimersByTime(699)
        expect(push).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(push).toHaveBeenCalledTimes(1)
        wrapper.unmount()
      } finally {
        vi.useRealTimers()
      }
    })

    it('goes to the report after the last test in the flow', async () => {
      vi.useFakeTimers()
      try {
        reset()
        const guided = useGuided()
        guided.stop()
        // benchmark is the last module in rail order (performance, order 70)
        const { wrapper, push } = await mountAt('benchmark')
        await flushPromises()
        await wrapper.find('[data-testid="pass-button"]').trigger('click')
        await flushPromises()
        vi.advanceTimersByTime(700)
        expect(push).toHaveBeenCalledWith('/report')
        wrapper.unmount()
      } finally {
        vi.useRealTimers()
      }
    })

    it('Skip schedules the advance to the next test (V1)', async () => {
      vi.useFakeTimers()
      try {
        reset()
        const guided = useGuided()
        guided.start()
        const { wrapper, push } = await mountAt('keyboard')
        await flushPromises()
        await wrapper.find('[data-testid="skip-button"]').trigger('click')
        await flushPromises()
        vi.advanceTimersByTime(699)
        expect(push).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(push).toHaveBeenCalledTimes(1)
        expect(push).toHaveBeenCalledWith('/test/mouse')
        wrapper.unmount()
        guided.stop()
      } finally {
        vi.useRealTimers()
      }
    })

    it('Skip goes to the report after the last test in the flow (V1)', async () => {
      vi.useFakeTimers()
      try {
        reset()
        const guided = useGuided()
        guided.start()
        // benchmark is the last module in rail order (performance, order 70)
        const { wrapper, push } = await mountAt('benchmark')
        await flushPromises()
        await wrapper.find('[data-testid="skip-button"]').trigger('click')
        await flushPromises()
        vi.advanceTimersByTime(700)
        expect(push).toHaveBeenCalledWith('/report')
        wrapper.unmount()
        guided.stop()
      } finally {
        vi.useRealTimers()
      }
    })

    it('confirmFail advances to the next test (V2)', async () => {
      vi.useFakeTimers()
      try {
        reset()
        const guided = useGuided()
        guided.start()
        const { wrapper, push } = await mountAt('keyboard')
        await flushPromises()
        await wrapper.find('[data-testid="fail-button"]').trigger('click')
        await flushPromises()
        await wrapper.find('textarea').setValue('crackles')
        await wrapper.find('[data-testid="fail-confirm-button"]').trigger('click')
        await flushPromises()
        expect(getStatus('keyboard')).toBe('failed')
        vi.advanceTimersByTime(700)
        expect(push).toHaveBeenCalledWith('/test/mouse')
        wrapper.unmount()
        guided.stop()
      } finally {
        vi.useRealTimers()
      }
    })

    it('cancelFail neither records a fail nor advances (V2)', async () => {
      vi.useFakeTimers()
      try {
        reset()
        const guided = useGuided()
        guided.start()
        const { wrapper, push } = await mountAt('keyboard')
        await flushPromises()
        await wrapper.find('[data-testid="fail-button"]').trigger('click')
        await flushPromises()
        await wrapper.find('textarea').setValue('crackles')
        // the first button in the panel is Cancel
        await wrapper.find('[data-testid="fail-panel"] button').trigger('click')
        await flushPromises()
        expect(getStatus('keyboard')).not.toBe('failed')
        vi.advanceTimersByTime(5000)
        expect(push).not.toHaveBeenCalled()
        wrapper.unmount()
        guided.stop()
      } finally {
        vi.useRealTimers()
      }
    })

    it('Retest never advances (V3)', async () => {
      vi.useFakeTimers()
      try {
        reset()
        const guided = useGuided()
        guided.start()
        const { wrapper, push } = await mountAt('keyboard')
        await flushPromises()
        await wrapper.find('[data-testid="retest-button"]').trigger('click')
        await flushPromises()
        vi.advanceTimersByTime(5000)
        expect(push).not.toHaveBeenCalled()
        wrapper.unmount()
        guided.stop()
      } finally {
        vi.useRealTimers()
      }
    })
  })

  describe('guided advance timer (V3)', () => {
    async function mountGuided() {
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          { path: '/', component: { template: '<div />' } },
          { path: '/test/:id', component: { template: '<div />' } },
          { path: '/report', component: { template: '<div />' } },
        ],
      })
      await router.push('/test/keyboard')
      await router.isReady()
      const push = vi.spyOn(router, 'push')
      const wrapper = mount(TestLayout, {
        props: { testId: 'keyboard', title: 'Keyboard' },
        global: { plugins: [i18n, router], stubs: { RouterLink } },
      })
      return { wrapper, router, push }
    }

    it('advances after 700ms once a verdict arms it, and not before', async () => {
      vi.useFakeTimers()
      try {
        reset()
        const guided = useGuided()
        guided.start()
        const { wrapper, push } = await mountGuided()
        await flushPromises()
        // mounting alone must not arm an advance
        vi.advanceTimersByTime(5000)
        expect(push).not.toHaveBeenCalled()
        // a verdict arms it
        await wrapper.find('[data-testid="pass-button"]').trigger('click')
        await flushPromises()
        vi.advanceTimersByTime(699)
        expect(push).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(push).toHaveBeenCalledTimes(1)
        wrapper.unmount()
        guided.stop()
      } finally {
        vi.useRealTimers()
      }
    })

    it('is cleared on unmount, so it never navigates after teardown', async () => {
      vi.useFakeTimers()
      try {
        reset()
        const guided = useGuided()
        guided.start()
        const { wrapper, push } = await mountGuided()
        await flushPromises()
        await wrapper.find('[data-testid="pass-button"]').trigger('click')
        await flushPromises()
        wrapper.unmount()
        vi.advanceTimersByTime(5000)
        expect(push).not.toHaveBeenCalled()
        guided.stop()
      } finally {
        vi.useRealTimers()
      }
    })

    it('is cleared on manual navigation, so a pending advance cannot fire', async () => {
      vi.useFakeTimers()
      try {
        reset()
        const guided = useGuided()
        guided.start()
        const { wrapper, router, push } = await mountGuided()
        await flushPromises()
        await wrapper.find('[data-testid="pass-button"]').trigger('click')
        await flushPromises()
        // the tester navigates by hand: the pending advance must be cancelled
        await router.push('/report')
        await flushPromises()
        vi.advanceTimersByTime(5000)
        // only the manual navigation is recorded, never a second (advance) push
        expect(push).toHaveBeenCalledTimes(1)
        expect(router.currentRoute.value.path).toBe('/report')
        wrapper.unmount()
        guided.stop()
      } finally {
        vi.useRealTimers()
      }
    })

    it('is cleared before re-arming, so only the last timer can fire', async () => {
      vi.useFakeTimers()
      try {
        reset()
        const guided = useGuided()
        guided.start()
        const { wrapper, push } = await mountGuided()
        await flushPromises()
        // a verdict arms the advance; re-arming (stop → start) must leave
        // exactly one pending advance
        await wrapper.find('[data-testid="pass-button"]').trigger('click')
        await flushPromises()
        guided.stop()
        guided.start()
        await flushPromises()
        // only one advance is armed: a single navigation after the delay
        vi.advanceTimersByTime(700)
        expect(push).toHaveBeenCalledTimes(1)
        wrapper.unmount()
        guided.stop()
      } finally {
        vi.useRealTimers()
      }
    })

    // W5 review #5: the timer's router.push must not leave an unhandled rejection.
    it('logs a rejected advance navigation instead of leaving it unhandled', async () => {
      vi.useFakeTimers()
      try {
        reset()
        const guided = useGuided()
        guided.start()
        const { wrapper, push } = await mountGuided()
        await flushPromises()
        const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
        push.mockRejectedValue(new Error('navigation aborted'))
        await wrapper.find('[data-testid="pass-button"]').trigger('click')
        await flushPromises()
        vi.advanceTimersByTime(700)
        await flushPromises()
        expect(errSpy).toHaveBeenCalled()
        errSpy.mockRestore()
        wrapper.unmount()
        guided.stop()
      } finally {
        vi.useRealTimers()
      }
    })
  })
})
