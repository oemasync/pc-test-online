import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitSparkline from './KitSparkline.vue'

describe('KitSparkline', () => {
  it('renders svg', () => {
    const w = mount(KitSparkline, { props: { values: [1, 2, 3] } })
    expect(w.find('svg').exists()).toBe(true)
  })
  it('aria-hidden by default', () => {
    const w = mount(KitSparkline, { props: { values: [1, 2, 3] } })
    expect(w.attributes('aria-hidden')).toBe('true')
  })
  it('label sets role img', () => {
    const w = mount(KitSparkline, { props: { values: [1, 2, 3], label: 'Signal' } })
    expect(w.attributes('role')).toBe('img')
  })
  it('fill renders path', () => {
    const w = mount(KitSparkline, { props: { values: [1, 2, 3], fill: true } })
    expect(w.find('path').exists()).toBe(true)
  })
  it('fixed domain', () => {
    const w = mount(KitSparkline, { props: { values: [1, 2, 3], min: 0, max: 10 } })
    expect(w.find('polyline').exists()).toBe(true)
  })
  it('empty values', () => {
    const w = mount(KitSparkline, { props: { values: [] } })
    expect(w.find('svg').exists()).toBe(true)
  })
})

