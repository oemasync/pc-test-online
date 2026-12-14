import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitRing from './KitRing.vue'

describe('KitRing', () => {
  it('native progress and aria', () => {
    const w = mount(KitRing, { props: { progress: 0.5, label: 'Progress' } })
    const bar = w.find('progress')
    expect(bar.exists()).toBe(true)
    expect(bar.attributes('value')).toBe('50')
    expect(bar.attributes('aria-label')).toBe('Progress')
  })
  it('renders slot', () => {
    const w = mount(KitRing, {
      props: { progress: 0.5, label: 'Progress' },
      slots: { default: '50%' },
    })
    expect(w.text()).toContain('50%')
  })
})
