import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { i18n } from '@/i18n'
import { reset } from '@/core/results'
import { clearHistory } from '@/core/history'
import ReportPage from './ReportPage.vue'

/* F3 (S3): /report measured CLS 0.1379 on mobile because the history section is
   rendered only after `await import('@/core/history')` resolves, so it inserts
   below the fold and pushes the page.

   The section is now rendered only when it has entries, so an empty history adds
   no box at all and there is nothing to reserve. The async report body above it
   still holds its boxes open (see the third test). */

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: { template: '<div />' } },
    { path: '/report', component: ReportPage },
  ],
})

describe('ReportPage history section reservation', () => {
  beforeEach(async () => {
    reset()
    clearHistory()
    sessionStorage.clear()
    await router.push('/report')
    await router.isReady()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('renders no history section at all when there is nothing saved', async () => {
    const wrapper = mount(ReportPage, {
      attachTo: document.body,
      global: { plugins: [i18n, router] },
    })
    await flushPromises()

    // No entries: the section is absent rather than an empty box, so the page
    // keeps the height it will have once the report lands.
    expect(wrapper.find('.report-page__history').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('No saved sessions')
    wrapper.unmount()
  })

  it('renders the history section once an entry exists', async () => {
    const { saveToHistory } = await import('@/core/history')
    const { buildReportV2 } = await import('@/core/report')
    saveToHistory(await buildReportV2('desktop'))
    const wrapper = mount(ReportPage, {
      attachTo: document.body,
      global: { plugins: [i18n, router] },
    })
    await flushPromises()

    expect(wrapper.find('.report-page__history').exists()).toBe(true)
    wrapper.unmount()
  })
  it('holds the async report body boxes open while currentReport is null', () => {
    const source = readSource()
    // The body is built from an async chunk; without these placeholders it
    // inserts above the history section and pushes it down (measured 0.1118).
    expect(source).toMatch(/report-page__body-pending--score/)
    expect(source).toMatch(/report-page__body-pending--results/)
    expect(source).toMatch(/\.report-page__body-pending--score \{[^}]*min-block-size:\s*\d+px/)
    expect(source).toMatch(/\.report-page__body-pending--results \{[^}]*min-block-size:\s*\d+px/)
  })
})

const readSource = () => readFileSync(resolve(process.cwd(), 'src/views/ReportPage.vue'), 'utf8')
