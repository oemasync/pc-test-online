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
   below the fold and pushes the page. The section now renders with a
   `--pending` class that reserves its final height until the chunk lands. */

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: { template: '<div />' } },
    { path: '/report', component: ReportPage },
  ],
})

const section = (wrapper: ReturnType<typeof mount>) => wrapper.get('.report-page__history')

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

  it('marks the section pending until the history chunk resolves', async () => {
    const wrapper = mount(ReportPage, {
      attachTo: document.body,
      global: { plugins: [i18n, router] },
    })
    await flushPromises()

    // The pending class is set from setup, so it is present on the first render
    // and only cleared once loadHistory() has the entries.
    expect(section(wrapper).classes()).toContain('report-page__history--pending')

    for (
      let i = 0;
      i < 60 && section(wrapper).classes().includes('report-page__history--pending');
      i++
    ) {
      await flushPromises()
      await new Promise((r) => setTimeout(r, 10))
    }
    expect(section(wrapper).classes()).not.toContain('report-page__history--pending')
    wrapper.unmount()
  })

  it('reserves a min-block-size while pending so the box does not move', () => {
    const source = readSource()
    const body = /\.report-page__history--pending\s*\{([^}]*)\}/.exec(source)
    expect(body).not.toBeNull()
    expect(body![1]).toMatch(/min-block-size:\s*\d+px/)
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
