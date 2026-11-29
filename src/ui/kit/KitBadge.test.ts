import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitBadge from './KitBadge.vue'

describe('KitBadge', () => {
  it('renders slot', () => {
    const w = mount(KitBadge, { slots: { default: 'New' } })
    expect(w.text()).toContain('New')
  })
  it('dot renders', () => {
    const w = mount(KitBadge, { props: { dot: true }, slots: { default: 'New' } })
    expect(w.find('.kit-badge__dot').exists()).toBe(true)
  })
  it('uppercase class', () => {
    const w = mount(KitBadge, { props: { uppercase: true }, slots: { default: 'New' } })
    expect(w.classes()).toContain('kit-badge--uppercase')
  })
})

