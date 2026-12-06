import { describe, expect, it, vi, afterEach } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { i18n } from '@/i18n'
import { reset } from '@/core/results'
import OverviewPage from './OverviewPage.vue'

/* W5 review #5: the hero Start button used `void router.push(...)`, so a rejected
   navigation surfaced as an unhandled rejection. */

const StubIcon = defineComponent({ render: () => h('svg') })

vi.mock('@/core/registry', () => ({
  getTestModules: () => [
    {
      id: 'keyboard',
      order: 1,
      titleKey: 'tests.keyboard.title',
      descriptionKey: 'tests.keyboard.description',
      icon: StubIcon,
      component: () => Promise.resolve(StubIcon),
      isSupported: () => true,
      profiles: { desktop: 'flow' },
    },
  ],
  getTestModule: (id: string) =>
    id === 'keyboard' ? { id, titleKey: 'tests.keyboard.title' } : undefined,
}))

describe('OverviewPage start button', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('swallows a rejected navigation instead of leaving it unhandled', async () => {
    reset()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: OverviewPage },
        { path: '/test/:id', component: { template: '<div />' } },
      ],
    })
    // watch-triggered navigations must not reject either
    const push = vi.spyOn(router, 'push')
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    await router.push('/')
    await router.isReady()
    push.mockRejectedValue(new Error('navigation aborted'))

    const wrapper = mount(OverviewPage, { global: { plugins: [i18n, router] } })
    await flushPromises()

    const start = wrapper.findAll('.hero__ctas button').at(0)!
    await start.trigger('click')
    await flushPromises()

    expect(push).toHaveBeenCalled()
    expect(errSpy).toHaveBeenCalled()
  })
})
