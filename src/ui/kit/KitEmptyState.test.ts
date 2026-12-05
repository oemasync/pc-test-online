import { mount } from '@vue/test-utils'
import { h } from 'vue'
import { describe, expect, it } from 'vitest'
import KitEmptyState from './KitEmptyState.vue'

describe('KitEmptyState', () => {
  it('renders title and body', () => {
    const w = mount(KitEmptyState, {
      props: { icon: h('span'), title: 'Empty', body: 'Nothing here' },
    })
    expect(w.text()).toContain('Empty')
    expect(w.text()).toContain('Nothing here')
  })
  it('renders actions slot', () => {
    const w = mount(KitEmptyState, {
      props: { icon: h('span'), title: 'Empty' },
      slots: { actions: 'Act' },
    })
    expect(w.text()).toContain('Act')
  })
})
