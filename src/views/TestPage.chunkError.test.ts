import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { i18n } from '@/i18n'
import TestPage from './TestPage.vue'
import { enter, leave } from '@/core/results'

/* W5 review #1: a module chunk that fails to load used to leave the page on the
   skeleton forever, with an unhandled rejection. These cases pin the recovery:
   the router's one-shot reload first, then a retry state. */

const CHUNK_RELOAD_KEY = 'pc-test-online:chunk-reload'

const modules: Array<{
  id: string
  order: number
  titleKey: string
  descriptionKey: string
  component: () => Promise<unknown>
  isSupported: () => boolean
  profiles: { desktop: string }
}> = [
  {
    id: 'a',
    order: 1,
    titleKey: 'tests.a.title',
    descriptionKey: 'tests.a.description',
    component: () =>
      Promise.reject(new Error('Failed to fetch dynamically imported module: /assets/a.js')),
    isSupported: () => true,
    profiles: { desktop: 'flow' },
  },
  {
    id: 'b',
    order: 2,
    titleKey: 'tests.b.title',
    descriptionKey: 'tests.b.description',
    component: () => Promise.reject(new Error('boom: not a chunk error')),
    isSupported: () => true,
    profiles: { desktop: 'flow' },
  },
]

vi.mock('@/core/registry', () => ({
  getTestModule: (id: string) => modules.find((m) => m.id === id),
  getTestModules: () => [...modules],
}))

vi.mock('@/core/results', () => ({
  getStatus: () => 'pending',
  skip: vi.fn(),
  start: vi.fn(),
  enter: vi.fn(),
  leave: vi.fn(),
}))

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/test/:id', component: TestPage }],
  })
}

describe('TestPage chunk-load failure', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.mocked(enter).mockClear()
    vi.mocked(leave).mockClear()
  })

  it('reloads once through the router guard on a chunk-load error', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    const router = makeRouter()
    await router.push('/test/a')
    await router.isReady()
    const wrapper = mount(TestPage, { global: { plugins: [i18n, router] } })
    await flushPromises()

    expect(assign).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe('1')
    // the one-shot reload is the whole recovery on the first failure: the page
    // is navigating, so nothing else is asserted about the rendered state here.
    expect(wrapper.find('[data-testid="module-load-error"]').exists()).toBe(false)
    vi.unstubAllGlobals()
  })

  it('shows a retry state when the failure is not a chunk error', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const router = makeRouter()
    await router.push('/test/b')
    await router.isReady()
    const wrapper = mount(TestPage, { global: { plugins: [i18n, router] } })
    await flushPromises()

    const box = wrapper.find('[data-testid="module-load-error"]')
    expect(box.exists()).toBe(true)
    expect(box.text()).toContain("This test couldn't be loaded")
    expect(wrapper.find('[data-testid="module-retry"]').exists()).toBe(true)
    expect(wrapper.find('.tp-loading').exists()).toBe(false)
    expect(errSpy).toHaveBeenCalled()
    errSpy.mockRestore()
  })

  it('does not reload twice for the same failure', async () => {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const router = makeRouter()
    await router.push('/test/a')
    await router.isReady()
    const wrapper = mount(TestPage, { global: { plugins: [i18n, router] } })
    await flushPromises()

    expect(assign).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="module-load-error"]').exists()).toBe(true)
    errSpy.mockRestore()
    vi.unstubAllGlobals()
  })

  it('leaves the module only when the id changed, not when usable flips', async () => {
    const router = makeRouter()
    await router.push('/test/b')
    await router.isReady()
    mount(TestPage, { global: { plugins: [i18n, router] } })
    await flushPromises()

    // one enter for the visit, and no leave for a module that was never active
    expect(enter).toHaveBeenCalledTimes(1)
    expect(enter).toHaveBeenCalledWith('b')
    expect(leave).not.toHaveBeenCalled()
  })

  it('retries the import when Try again is pressed', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    let attempts = 0
    const mod = {
      id: 'b',
      order: 1,
      titleKey: 'tests.b.title',
      descriptionKey: 'tests.b.description',
      component: () => {
        attempts++
        return attempts === 1
          ? Promise.reject(new Error('boom: not a chunk error'))
          : Promise.resolve({ default: { template: '<div data-testid="mod-b">B</div>' } })
      },
      isSupported: () => true,
      profiles: { desktop: 'flow' },
    }
    modules[1] = mod
    const router = makeRouter()
    await router.push('/test/b')
    await router.isReady()
    const wrapper = mount(TestPage, { global: { plugins: [i18n, router] } })
    await flushPromises()
    expect(wrapper.find('[data-testid="module-load-error"]').exists()).toBe(true)

    await wrapper.find('[data-testid="module-retry"]').trigger('click')
    await flushPromises()

    expect(attempts).toBe(2)
    expect(wrapper.find('[data-testid="module-load-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="mod-b"]').exists()).toBe(true)
    errSpy.mockRestore()
  })
})
