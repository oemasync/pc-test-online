import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitCallout from './KitCallout.vue'

describe('KitCallout', () => {
  it('renders title and slot', () => {
    const w = mount(KitCallout, { props: { title: 'Info' }, slots: { default: 'Msg' } })
    expect(w.text()).toContain('Info')
    expect(w.text()).toContain('Msg')
  })
  it('role status by default', () => {
    const w = mount(KitCallout, { props: { title: 'Info' } })
    expect(w.attributes('role')).toBe('status')
  })
  it('assertive role alert', () => {
    const w = mount(KitCallout, { props: { title: 'Warn', assertive: true } })
    expect(w.attributes('role')).toBe('alert')
  })
})

