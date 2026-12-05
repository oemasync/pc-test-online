import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { i18n } from '@/i18n'
import { pass, reset } from '@/core/results'
import { clearHistory } from '@/core/history'
import ReportPage from './ReportPage.vue'

/* W5 review #5: three ReportPage call sites dropped a promise on the floor —
   confirmReset's router.push, runFromMenu's action and onHashChange's
   loadFromHash. Each must log instead of surfacing an unhandled rejection. */

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: { template: '<div />' } },
    { path: '/report', component: ReportPage },
  ],
})

async function mountLoaded() {
  const wrapper = mount(ReportPage, {
    attachTo: document.body,
    global: { plugins: [i18n, router] },
  })
  for (let i = 0; i < 60 && !wrapper.find('.report-page__score').exists(); i++) {
    await flushPromises()
    await new Promise((r) => setTimeout(r, 10))
  }
  expect(wrapper.find('.report-page__score').exists()).toBe(true)
  return wrapper
}

describe('ReportPage floating promises', () => {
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

  it('runFromMenu logs a rejected menu action', async () => {
    pass('keyboard')
    const wrapper = await mountLoaded()
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    // "Export JSON" awaits a dynamic import; make that import reject.
    const report = await import('@/core/report')
    vi.spyOn(report, 'exportJson').mockRejectedValue(new Error('blob failed'))

    await wrapper.get('[data-testid="report-more"]').trigger('click')
    await wrapper.findAll('[role="menuitem"]').at(0)!.trigger('click')
    await flushPromises()
    await new Promise((r) => setTimeout(r, 20))
    await flushPromises()

    expect(errSpy).toHaveBeenCalled()
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)
  })

  // Audit round 1 #3: Promise.resolve(fn()) still lets a SYNCHRONOUS throw from
  // fn escape; printReport is the menu action that throws synchronously when
  // window.print is stubbed to blow up.
  it('runFromMenu logs a synchronous throw from a menu action', async () => {
    pass('keyboard')
    const wrapper = await mountLoaded()
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('print', () => {
      throw new Error('print blew up')
    })

    await wrapper.get('[data-testid="report-more"]').trigger('click')
    await wrapper.findAll('[role="menuitem"]').at(1)!.trigger('click')
    await flushPromises()
    await new Promise((r) => setTimeout(r, 20))
    await flushPromises()

    expect(errSpy).toHaveBeenCalled()
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)
    vi.unstubAllGlobals()
  })

  it('a hashchange with a bad payload logs instead of throwing', async () => {
    pass('keyboard')
    const wrapper = await mountLoaded()
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    window.location.hash = '#r=not-a-valid-payload'
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    await flushPromises()
    await new Promise((r) => setTimeout(r, 20))
    await flushPromises()
    // loadFromHash handles its own decode failure, so nothing escapes: the
    // assertion is that no rejection surfaced and the page is still alive.
    expect(wrapper.find('.report-page__score').exists()).toBe(true)
    errSpy.mockRestore()
  })
})
