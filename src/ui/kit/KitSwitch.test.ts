import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitSwitch from './KitSwitch.vue'

describe('KitSwitch', () => {
  it('aria-checked reflects model', () => {
    const w = mount(KitSwitch, { props: { modelValue: false, label: 'Enable' } })
    expect(w.find('button').attributes('aria-checked')).toBe('false')
  })
  it('emits toggle on click', async () => {
    const w = mount(KitSwitch, { props: { modelValue: false, label: 'Enable' } })
    await w.find('button').trigger('click')
    expect(w.emitted('update:modelValue')?.[0]).toEqual([true])
  })
})

