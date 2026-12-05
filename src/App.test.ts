import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { nextTick, ref } from 'vue'
import App from '@/App.vue'
import TestLayout from '@/ui/TestLayout.vue'
import { i18n } from '@/i18n'

// Every test mounts a whole shell against document.body, so the wrappers have
// to go again: a leftover h1 keeps focus and the next test reads a dead node.
const mounted: VueWrapper[] = []

function mountApp(router: ReturnType<typeof createRouter>): VueWrapper {
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [i18n, router] } })
  mounted.push(wrapper)
  return wrapper
}

afterEach(() => {
  while (mounted.length > 0) mounted.pop()?.unmount()
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('App shell a11y', () => {
  it('renders a skip link to main content', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<h1>Home</h1>' } }],
    })
    await router.push('/')
    await router.isReady()
    const wrapper = mountApp(router)
    await nextTick()
    const skip = wrapper.find('a.skip-link')
    expect(skip.exists()).toBe(true)
    expect(skip.attributes('href')).toBe('#main-content')
  })

  it('moves focus to the page heading on route change', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<h1 tabindex="-1">Home</h1>' } },
        { path: '/summary', component: { template: '<h1 tabindex="-1">Summary</h1>' } },
      ],
    })
    await router.push('/')
    await router.isReady()
    mountApp(router)
    await nextTick()
    await flushPromises()
    vi.useFakeTimers()
    await router.push('/summary')
    await nextTick()
    await flushPromises()
    vi.runAllTimers()
    await nextTick()
    await flushPromises()
    expect(document.activeElement?.textContent).toContain('Summary')
  })

  it('keeps looking for a late heading instead of settling on main', async () => {
    // A lazily loaded route renders its h1 a few ticks after the navigation:
    // the shell must wait for it rather than parking focus on main.
    const Late = {
      template: '<h1 v-if="ready" tabindex="-1">Late</h1>',
      setup: () => {
        const ready = ref(false)
        window.setTimeout(() => {
          ready.value = true
        }, 120)
        return { ready }
      },
    }
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<h1 tabindex="-1">Home</h1>' } },
        { path: '/late', component: Late },
      ],
    })
    await router.push('/')
    await router.isReady()
    const wrapper = mountApp(router)
    await nextTick()
    await flushPromises()
    vi.useFakeTimers()
    await router.push('/late')
    await nextTick()
    await flushPromises()
    // the heading appears on a microtask after the fake timer fires, so the
    // retry chain needs a later tick to see it
    vi.advanceTimersByTime(200)
    await nextTick()
    await flushPromises()
    vi.advanceTimersByTime(200)
    await nextTick()
    await flushPromises()
    // the shell that mounted last owns the focus, not a leftover from an earlier test
    expect(wrapper.element.contains(document.activeElement)).toBe(true)
    expect(document.activeElement?.textContent).toContain('Late')
  })

  it('does not move focus on initial load', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<h1 tabindex="-1">Home</h1>' } }],
    })
    await router.push('/')
    await router.isReady()
    mountApp(router)
    await nextTick()
    await flushPromises()
    vi.useFakeTimers()
    vi.runAllTimers()
    await nextTick()
    await flushPromises()
    // nothing in the page takes focus on the first render: body (or the shell
    // root) stays active, never the heading itself
    expect(document.activeElement?.textContent?.trim() ?? '').not.toBe('Home')
  })
})

describe('TestLayout a11y', () => {
  it('announces a verdict exactly once, through the toast status region', async () => {
    const { reset } = await import('@/core/results')
    const { useToasts } = await import('@/ui/toast')
    reset()
    useToasts().value = []
    const wrapper = mount(TestLayout, {
      props: { testId: 'keyboard', title: 'Keyboard', canPass: true },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })
    mounted.push(wrapper)
    // the dock status is a plain readout: it must not be a second live region
    expect(wrapper.find('.tl__status').attributes('aria-live')).toBeUndefined()
    expect(wrapper.text()).toContain('Not started')
    const passBtn = wrapper.findAll('button').find((b) => b.text() === 'Pass')
    await passBtn?.trigger('click')
    await nextTick()
    await flushPromises()
    expect(wrapper.find('.tl__status').text()).toContain('Passed')
    // one polite announcement for the verdict, not one per region
    const messages = useToasts().value.map((toast) => toast.message)
    expect(messages.filter((message) => /passed/i.test(message))).toHaveLength(1)
  })
})
