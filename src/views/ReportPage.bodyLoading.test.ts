import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { i18n } from '@/i18n'
import { reset } from '@/core/results'
import { clearHistory } from '@/core/history'
import ReportPage from './ReportPage.vue'

/* Audit round 1, finding 1: the F3 placeholders are gated on bodyLoading, not
   just !currentReport. A shared link that fails to decode sets sharedError and
   never builds a report, and a buildReportV2('desktop') rejection leaves report null, so
   a !currentReport gate left ~540px of empty boxes on screen permanently. */

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: { template: '<div />' } },
    { path: '/report', component: ReportPage },
  ],
})

const placeholders = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll('.report-page__body-pending')

async function mountAt(hash: string) {
  window.location.hash = hash
  const wrapper = mount(ReportPage, {
    attachTo: document.body,
    global: { plugins: [i18n, router] },
  })
  await flushPromises()
  return wrapper
}

/** Let the pending placeholders settle (loadFromHash + loadHistory). */
async function settle(wrapper: ReturnType<typeof mount>) {
  for (let i = 0; i < 80; i++) {
    await flushPromises()
    await new Promise((r) => setTimeout(r, 10))
    if (!wrapper.find('.report-page__body-pending').exists()) return
  }
}

describe('ReportPage body placeholders only while loading', () => {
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
    window.location.hash = ''
  })

  it('an invalid #r= hash leaves no placeholder in the DOM', async () => {
    const wrapper = await mountAt('#r=not-a-valid-payload')
    await settle(wrapper)

    expect(wrapper.find('.report-page__body-pending').exists()).toBe(false)
    expect(wrapper.findAll('.report-page__body-pending').length).toBe(0)
    // The failure is still reported to the user, not swallowed.
    expect(wrapper.text()).toContain(i18n.global.t('report.sharedInvalid'))
    wrapper.unmount()
  })

  it('a build failure leaves no placeholder', async () => {
    const spy = vi.spyOn(await import('@/core/report'), 'buildReportV2')
    spy.mockRejectedValueOnce(new Error('boom'))

    const wrapper = await mountAt('')
    await settle(wrapper)

    expect(wrapper.findAll('.report-page__body-pending').length).toBe(0)
    spy.mockRestore()
    wrapper.unmount()
  })

  it('shows the placeholder while pending and removes it once the report arrives', async () => {
    const wrapper = mount(ReportPage, {
      attachTo: document.body,
      global: { plugins: [i18n, router] },
    })

    // First render: the body is in flight, so the boxes are held open.
    expect(placeholders(wrapper).length).toBeGreaterThan(0)

    await settle(wrapper)
    expect(wrapper.find('.report-page__score').exists()).toBe(true)
    expect(wrapper.findAll('.report-page__body-pending').length).toBe(0)
    wrapper.unmount()
  })

  it('gates the placeholders on bodyLoading in the template', () => {
    const source = readSource()
    expect(source).toMatch(/v-if="bodyLoading && !currentReport"/)
    // bodyLoading starts true and is cleared in a finally, so it cannot stick.
    expect(source).toMatch(/const bodyLoading = ref\(true\)/)
    expect(source).toMatch(/finally \{\s*bodyLoading\.value = false/)
  })
})

const readSource = () => readFileSync(resolve(process.cwd(), 'src/views/ReportPage.vue'), 'utf8')
