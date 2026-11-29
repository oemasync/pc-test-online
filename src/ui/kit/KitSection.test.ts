import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitSection from './KitSection.vue'

describe('KitSection', () => {
  it('renders title and description', () => {
    const w = mount(KitSection, { props: { title: 'Section', description: 'Desc' } })
    expect(w.text()).toContain('Section')
    expect(w.text()).toContain('Desc')
  })
  it('eyebrow', () => {
    const w = mount(KitSection, { props: { title: 'Section', eyebrow: 'Eyebrow' } })
    expect(w.text()).toContain('Eyebrow')
  })
  it('actions slot', () => {
    const w = mount(KitSection, { props: { title: 'Section' }, slots: { actions: 'Act' } })
    expect(w.text()).toContain('Act')
  })
})

