import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitRing from './KitRing.vue'

describe('KitRing', () => {
  it('role progressbar and aria', () => {
    const w = mount(KitRing, { props: { progress: 0.5, label: 'Progress' } })
    expect(w.attributes('role')).toBe('progressbar')
    expect(w.attributes('aria-valuenow')).toBe('50')
  })
  it('renders slot', () => {
    const w = mount(KitRing, {
      props: { progress: 0.5, label: 'Progress' },
      slots: { default: '50%' },
    })
    expect(w.text()).toContain('50%')
  })
})
