import { describe, expect, it, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { i18n } from '@/i18n'
import { fail, pass, reset, setMetrics } from '@/core/results'
import ReportPage from './ReportPage.vue'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: { template: '<div />' } },
    { path: '/report', component: ReportPage },
  ],
})

function mountPage() {
  return mount(ReportPage, { global: { plugins: [i18n, router] } })
}

/** The report is built asynchronously (dynamic import) after mount. */
async function mountLoaded() {
  const wrapper = mountPage()
  for (let i = 0; i < 40 && !wrapper.find('.worker').exists(); i++) {
    await flushPromises()
    await new Promise((r) => setTimeout(r, 10))
  }
  return wrapper
}

describe('ReportPage', () => {
  beforeEach(async () => {
    reset()
    await router.push('/report')
    await router.isReady()
  })

  it('shows the failure note even when the result has no metrics', async () => {
    fail('gamepad', undefined, 'No controller detected — the Xbox pad never showed up.')
    const wrapper = await mountLoaded()

    const note = wrapper.get('.worker__note .kit-callout')
    expect(note.text()).toContain('No controller detected')

    // the card has no metric band at all, but the note still renders
    const card = wrapper.get('.worker')
    expect(card.find('.readings').exists()).toBe(false)
    expect(card.find('.worker__note').exists()).toBe(true)
  })

  it('shows both the metrics and the failure note when both exist', async () => {
    fail('keyboard', undefined, 'Two keys never registered.')
    setMetrics('keyboard', [
      { key: 'keys', labelKey: 'keyboard.metrics.keys', value: 2, unit: '', tone: 'danger' },
    ])
    const wrapper = await mountLoaded()

    const card = wrapper.get('.worker')
    expect(card.find('.readings').exists()).toBe(true)
    expect(card.find('.worker__note .kit-callout').text()).toContain('Two keys never registered')
  })

  it('renders no note block for a clean pass', async () => {
    pass('display')
    const wrapper = await mountLoaded()

    expect(wrapper.find('.worker__note').exists()).toBe(false)
  })
})