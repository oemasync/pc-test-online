import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitStatGrid from './KitStatGrid.vue'

describe('KitStatGrid', () => {
  it('renders slot', () => {
    const w = mount(KitStatGrid, { slots: { default: 'X' } })
    expect(w.text()).toContain('X')
  })
})

