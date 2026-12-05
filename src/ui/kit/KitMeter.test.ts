import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitMeter from './KitMeter.vue'

describe('KitMeter', () => {
  it('role meter and aria', () => {
    const w = mount(KitMeter, { props: { value: 50, label: 'Level' } })
    expect(w.attributes('role')).toBe('meter')
    expect(w.attributes('aria-valuenow')).toBe('50')
  })
  it('showValue integer', () => {
    const w = mount(KitMeter, { props: { value: 50, label: 'Level', showValue: true } })
    expect(w.text()).toContain('50')
  })
  it('showValue decimal', () => {
    const w = mount(KitMeter, { props: { value: 50.5, label: 'Level', showValue: true } })
    expect(w.text()).toContain('50.5')
  })
  it('peak renders', () => {
    const w = mount(KitMeter, { props: { value: 50, peak: 70, label: 'Level' } })
    expect(w.find('.kit-meter__peak').exists()).toBe(true)
  })
  it('zones tone', () => {
    const w = mount(KitMeter, {
      props: {
        value: 90,
        label: 'Level',
        zones: [
          { from: 0, tone: 'success' },
          { from: 80, tone: 'danger' },
        ],
      },
    })
    // The tone reaches the DOM as a class, not an inline var(): an inline
    // `background: var(--color-danger)` never painted on the live meter.
    expect(w.find('.kit-meter__fill').classes()).toContain('kit-meter__fill--danger')
  })
  it('segments renders cells', () => {
    const w = mount(KitMeter, { props: { value: 50, label: 'VU', segments: 4 } })
    expect(w.findAll('.kit-meter__cell').length).toBe(4)
  })
  it('root has height class for each size', () => {
    for (const size of ['sm', 'md', 'lg'] as const) {
      const w = mount(KitMeter, { props: { value: 50, label: 'Level', height: size } })
      expect(w.classes()).toContain(`kit-meter--${size}`)
    }
  })
})
