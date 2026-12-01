import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import StatTile from './StatTile.vue'

describe('StatTile', () => {
  it('is not a live region by default (continuously updating readouts)', () => {
    const wrapper = mount(StatTile, { props: { label: 'WPM', value: 42 } })
    const root = wrapper.element as HTMLElement
    expect(root.getAttribute('aria-live')).toBe('off')
    expect(root.getAttribute('aria-atomic')).toBeNull()
  })

  it('announces via aria-live when the caller opts in', () => {
    const wrapper = mount(StatTile, { props: { label: 'WPM', value: 42, live: 'polite' } })
    const root = wrapper.element as HTMLElement
    expect(root.getAttribute('aria-live')).toBe('polite')
    expect(root.getAttribute('aria-atomic')).toBe('true')
  })
})