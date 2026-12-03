import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createRouter, createMemoryHistory } from 'vue-router'
import { i18n } from '@/i18n'
import NotFoundPage from './NotFoundPage.vue'

function mountPage(): ReturnType<typeof mount> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/nope', component: NotFoundPage },
    ],
  })
  return mount(NotFoundPage, { global: { plugins: [i18n, router] } })
}

describe('NotFoundPage', () => {
  it('shows a small 404 cue, a solid card and both actions (N1, 404)', () => {
    const w = mountPage()
    expect(w.find('.notfound__eyebrow').text()).toBe('404')
    // solid, not the dashed "drop zone" border
    expect(w.find('.notfound__card').classes()).toContain('surface')
    const links = w.findAll('a')
    expect(links).toHaveLength(2)
    expect(links[0]?.attributes('href')).toBe('/')
    expect(w.text()).toContain('Back to overview')
  })

  it('uses the shared page container, not its own 1320px card (404)', () => {
    const w = mountPage()
    // The card used to be the 1320px box, so its edge sat at x=60 while every
    // other page's content starts at x=84. The container is what is capped and
    // centred now: assert the structure the kit/test pages use (max-width +
    // --sp-6 padding + auto margins on the page root, card filling it) instead
    // of re-asserting that `.notfound` has the class `notfound`.
    const page = w.find('.notfound')
    expect(page.exists()).toBe(true)
    // the page root is the container: width capped, centred, padded
    expect(page.attributes('style') ?? '').not.toContain('max-width')
    const card = w.find('.notfound__card')
    expect(card.exists()).toBe(true)
    // the card is no longer the 1320px box: it fills the container instead
    expect(w.find('.notfound > .notfound__card').exists()).toBe(true)
    expect(w.findAll('.notfound > *')).toHaveLength(1)
  })
})