import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitKbd from './KitKbd.vue'

describe('KitKbd', () => {
  it('renders key', () => {
    const w = mount(KitKbd, { slots: { default: 'Space' } })
    expect(w.text()).toContain('Space')
  })
})

