import { describe, expect, it, vi, beforeEach } from 'vitest'
import { nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory, type Router } from 'vue-router'
import { i18n } from '@/i18n'
import TestPage from '@/views/TestPage.vue'
import { useGuided } from '@/ui/shell/useGuided'

/* Audit w5-a11y finding 4 (4.1.3 Status Messages). The guided step indicator
   changed 1/12 -> 2/12 with no role and no aria-live, so a screen reader never
   announced the step. It is now role="status" aria-live="polite" aria-atomic.

   The second case pins "does not announce on every re-render": the live region
   only announces when its text changes, so an unrelated re-render must leave the
   text (and therefore the announcement) untouched. */

const Probe = { name: 'Probe', template: '<div>probe</div>' }

const globals = vi.hoisted(() => ({ mod: null as unknown }))

vi.mock('@/core/registry', () => ({
  getTestModule: (id: string) =>
    globals.mod && (globals.mod as { id: string }).id === id ? globals.mod : undefined,
  getTestModules: () => (globals.mod ? [globals.mod] : []),
}))

vi.mock('@/core/environment', () => ({
  detectCapabilities: () => Promise.resolve({}),
}))

function makeRouter(): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/test/:id', component: TestPage }],
  })
}

async function openGuided(id: string) {
  const router = makeRouter()
  await router.push(`/test/${id}`)
  await router.isReady()
  const wrapper = mount(TestPage, { global: { plugins: [i18n, router] } })
  await flushPromises()
  return wrapper
}

describe('TestPage guided step indicator', () => {
  beforeEach(() => {
    sessionStorage.clear()
    globals.mod = {
      id: 'a',
      order: 0,
      titleKey: 'tests.a.title',
      descriptionKey: 'tests.a.description',
      component: () => Promise.resolve({ default: Probe }),
      isSupported: () => true,
      profiles: { desktop: 'flow' },
    }
  })

  it('is a polite live region so each step is announced', async () => {
    useGuided().start()
    const wrapper = await openGuided('a')
    const guided = wrapper.find('.tp-head__guided')
    expect(guided.exists()).toBe(true)
    // Native <output> carries implicit role=status (GitRoll: use <output>).
    expect(guided.element.tagName).toBe('OUTPUT')
    expect(guided.attributes('aria-live')).toBe('polite')
    expect(guided.attributes('aria-atomic')).toBe('true')
    expect(guided.text()).toContain('Guided check')
    wrapper.unmount()
    useGuided().stop()
  })

  it('does not change its text on an unrelated re-render', async () => {
    useGuided().start()
    const wrapper = await openGuided('a')
    const before = wrapper.find('.tp-head__guided').text()

    // An unrelated state change re-renders the page but not the step.
    await wrapper.setProps({})
    await nextTick()
    await flushPromises()

    expect(wrapper.find('.tp-head__guided').text()).toBe(before)
    wrapper.unmount()
    useGuided().stop()
  })
})
