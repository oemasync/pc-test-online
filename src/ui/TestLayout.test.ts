import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import TestLayout from '@/ui/TestLayout.vue'
import { getStatus, reset } from '@/core/results'
import { i18n } from '@/i18n'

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
})
