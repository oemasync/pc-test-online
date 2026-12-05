import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { createRouter, createMemoryHistory } from 'vue-router'
import KitButton from './KitButton.vue'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: { template: '<div />' } },
    { path: '/report', component: { template: '<div />' } },
  ],
})

describe('KitButton', () => {
  it('renders label', () => {
    const w = mount(KitButton, { slots: { default: 'Save' } })
    expect(w.text()).toContain('Save')
  })
  it('emits click', async () => {
    const w = mount(KitButton, { slots: { default: 'Save' } })
    await w.trigger('click')
    expect(w.emitted('click')).toHaveLength(1)
  })
  it('disabled prevents click', async () => {
    const w = mount(KitButton, { props: { disabled: true }, slots: { default: 'Save' } })
    await w.trigger('click')
    expect(w.emitted('click')).toBeUndefined()
  })
  it('loading sets aria-busy', () => {
    const w = mount(KitButton, { props: { loading: true }, slots: { default: 'Save' } })
    expect(w.attributes('aria-busy')).toBe('true')
  })
  it('disabled click guard', () => {
    const w = mount(KitButton, { props: { disabled: true }, slots: { default: 'Save' } })
    const ev = { preventDefault: vi.fn(), stopPropagation: vi.fn() } as unknown as MouseEvent
    ;(w.vm as { onClick: (e: MouseEvent) => void }).onClick(ev)
    expect(ev.preventDefault).toHaveBeenCalled()
    expect(w.emitted('click')).toBeUndefined()
  })
  it('iconOnly without aria-label warns', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    mount(KitButton, { props: { iconOnly: true }, slots: { default: '' } })
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })
  it('loading disables a router-link button too', () => {
    const w = mount(KitButton, {
      props: { to: '/report', loading: true },
      slots: { default: 'Go' },
      global: { plugins: [router] },
    })
    expect(w.attributes('disabled')).toBeDefined()
    expect(w.attributes('aria-busy')).toBe('true')
  })
  it('a plain router-link button is not disabled', () => {
    const w = mount(KitButton, {
      props: { to: '/report' },
      slots: { default: 'Go' },
      global: { plugins: [router] },
    })
    expect(w.attributes('disabled')).toBe('false')
  })
})
