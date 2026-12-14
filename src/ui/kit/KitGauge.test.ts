import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitGauge from './KitGauge.vue'

describe('KitGauge', () => {
  it('role meter', () => {
    const w = mount(KitGauge, { props: { value: 50, label: 'THD' } })
    expect(w.attributes('role')).toBe('meter')
    expect(w.attributes('aria-valuenow')).toBe('50')
  })
  it('renders value', () => {
    const w = mount(KitGauge, { props: { value: 5, label: 'THD', decimals: 1 } })
    expect(w.text()).toContain('5.0')
  })
  it('zones tone', () => {
    const w = mount(KitGauge, {
      props: {
        value: 9,
        label: 'THD',
        zones: [
          { from: 0, tone: 'success' },
          { from: 5, tone: 'danger' },
        ],
      },
    })
    expect(w.html()).toContain('var(--color-danger)')
  })
  it('caption', () => {
    const w = mount(KitGauge, { props: { value: 5, label: 'THD', caption: 'cap' } })
    expect(w.text()).toContain('cap')
  })
  it('unit', () => {
    const w = mount(KitGauge, { props: { value: 5, label: 'THD', unit: '%' } })
    expect(w.text()).toContain('%')
  })
})
