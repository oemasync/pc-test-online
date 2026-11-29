import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitMetric from './KitMetric.vue'

describe('KitMetric', () => {
  it('renders label and value', () => {
    const w = mount(KitMetric, { props: { label: 'CPU', value: 42 } })
    expect(w.text()).toContain('CPU')
    expect(w.text()).toContain('42')
  })
  it('null value renders dash', () => {
    const w = mount(KitMetric, { props: { label: 'Mem', value: null } })
    expect(w.text()).toContain('—')
  })
  it('aria-label', () => {
    const w = mount(KitMetric, { props: { label: 'CPU', value: 1 } })
    expect(w.attributes('aria-label')).toBe('CPU')
  })
})

