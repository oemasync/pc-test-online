import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitSelect from './KitSelect.vue'

describe('KitSelect', () => {
  const opts = [
    { value: 'a', label: 'A' },
    { value: 'b', label: 'B' },
  ]
  it('renders label and options', () => {
    const w = mount(KitSelect, { props: { modelValue: 'a', options: opts, label: 'Pick' } })
    expect(w.text()).toContain('Pick')
    expect(w.findAll('option').length).toBe(2)
  })
  it('emits update on change', async () => {
    const w = mount(KitSelect, { props: { modelValue: 'a', options: opts, label: 'Pick' } })
    await w.find('select').setValue('b')
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['b'])
  })
})
