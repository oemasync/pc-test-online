import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitCard from './KitCard.vue'

describe('KitCard', () => {
  it('renders default slot', () => {
    const w = mount(KitCard, { slots: { default: 'Body' } })
    expect(w.text()).toContain('Body')
  })
  it('renders header/footer slots', () => {
    const w = mount(KitCard, { slots: { header: 'H', default: 'B', footer: 'F' } })
    expect(w.text()).toContain('H')
    expect(w.text()).toContain('F')
  })
  it('interactive class', () => {
    const w = mount(KitCard, { props: { interactive: true } })
    expect(w.classes()).toContain('kit-card--interactive')
  })
})

