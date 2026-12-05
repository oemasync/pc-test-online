import { mount, flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { nextTick } from 'vue'
import App from '@/App.vue'
import { i18n } from '@/i18n'

/* Audit w5-a11y finding 1 (4.1.2 Name, Role, Value). Below 720px App.vue hides
   .tabs__label with display:none, which removes the only text the three top-bar
   links had — axe reports link-name on every route at 390/320px. The links now
   carry an explicit aria-label, so the name survives the hidden label.

   The accessible name is asserted through the DOM (aria-label), not through
   layout: happy-dom does not apply the media query, so a computed-style check
   here would pass on the broken build too. e2e/a11y.spec.ts covers the real
   390px scan. */

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<h1>Home</h1>' } },
      { path: '/report', component: { template: '<h1>Report</h1>' } },
    ],
  })
}

async function mountApp() {
  const router = makeRouter()
  await router.push('/')
  await router.isReady()
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [i18n, router] } })
  await nextTick()
  await flushPromises()
  return wrapper
}

describe('App top-bar navigation names', () => {
  it('every top-bar link has an explicit accessible name', async () => {
    const wrapper = await mountApp()
    const items = wrapper.findAll('.tabs__item')
    expect(items).toHaveLength(3)
    for (const item of items) {
      expect(item.attributes('aria-label'), 'aria-label is the accessible name').toBeTruthy()
      expect(item.attributes('aria-label')!.trim().length).toBeGreaterThan(0)
    }
    wrapper.unmount()
  })

  it('the names match the visible labels, so Label in Name holds', async () => {
    const wrapper = await mountApp()
    for (const item of wrapper.findAll('.tabs__item')) {
      expect(item.attributes('aria-label')).toBe(item.find('.tabs__label').text())
    }
    wrapper.unmount()
  })
})
