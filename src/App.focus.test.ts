import { mount, flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { nextTick } from 'vue'
import App from '@/App.vue'
import { i18n } from '@/i18n'

/* Audit w5-a11y finding 3 (2.4.3 Focus Order). <Transition name="route"
   mode="out-in"> keeps the outgoing page in the DOM for the 200ms leave, so the
   first h1 the focus watcher finds belongs to the page that is leaving.
   Focusing it puts focus on a node that unmounts immediately after and it drops
   to <body>, with the retry budget already spent before the incoming h1 mounts.

   jsdom applies no CSS transition, so the leave window cannot be reproduced by
   the real <Transition> here; the leaving subtree is injected with the same
   class Vue applies (.route-leave-active), which is exactly what the watcher
   now skips. e2e/a11y.spec.ts covers the real 200ms transition. */

function page(title: string) {
  return { template: `<h1>${title}</h1>` }
}

async function mountAt(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/a', component: page('Page A') },
      { path: '/b', component: page('Page B') },
    ],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [i18n, router] } })
  await nextTick()
  await flushPromises()
  return { wrapper, router }
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('App route-change focus', () => {
  it('focus lands on the incoming h1, not the leaving one', async () => {
    const { wrapper, router } = await mountAt('/a')
    expect(document.activeElement?.textContent).toContain('Page A')

    // The outgoing page, still in the DOM and first in main, as during the leave.
    const main = document.querySelector('main')!
    const leaving = document.createElement('div')
    leaving.className = 'route-leave-active'
    leaving.innerHTML = '<h1 tabindex="-1">Leaving A</h1>'
    main.prepend(leaving)
    expect(main.querySelector('h1')?.textContent).toBe('Leaving A')

    vi.useFakeTimers()
    await router.push('/b')
    await nextTick()
    await flushPromises()

    // The leave finishes and the outgoing subtree is removed; the incoming page
    // is now the only h1 in main.
    leaving.remove()
    vi.runAllTimers()
    await nextTick()
    await flushPromises()

    expect(document.activeElement?.tagName).toBe('H1')
    expect(document.activeElement?.textContent).toContain('Page B')
    wrapper.unmount()
  })
})
