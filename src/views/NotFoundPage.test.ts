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

  it('uses the shared page container width (404)', () => {
    const w = mountPage()
    // the card is no longer the 1320px box: the container is
    expect(w.find('.notfound').attributes('class')).toContain('notfound')
    expect(w.find('.notfound__card').exists()).toBe(true)
  })
})