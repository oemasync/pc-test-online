import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitSegmented from './KitSegmented.vue'

describe('KitSegmented', () => {
  const opts = [
    { value: 'a', label: 'A' },
    { value: 'b', label: 'B', disabled: true },
    { value: 'c', label: 'C' },
  ]
  it('renders options', () => {
    const w = mount(KitSegmented, { props: { modelValue: 'a', options: opts, label: 'Choice' } })
    expect(w.text()).toContain('A')
    expect(w.text()).toContain('C')
  })
  it('aria-checked', () => {
    const w = mount(KitSegmented, { props: { modelValue: 'a', options: opts, label: 'Choice' } })
    expect(w.find('[role="radio"][aria-checked="true"]').text()).toContain('A')
  })
  it('emits on click', async () => {
    const w = mount(KitSegmented, { props: { modelValue: 'a', options: opts, label: 'Choice' } })
    await w.findAll('button').at(2)!.trigger('click')
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['c'])
  })
  it('keyboard ArrowRight skips disabled', async () => {
    const w = mount(KitSegmented, { props: { modelValue: 'a', options: opts, label: 'Choice' } })
    await w.findAll('button').at(0)!.trigger('keydown', { key: 'ArrowRight' })
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['c'])
  })
  it('keyboard ArrowLeft', async () => {
    const w = mount(KitSegmented, { props: { modelValue: 'c', options: opts, label: 'Choice' } })
    await w.findAll('button').at(2)!.trigger('keydown', { key: 'ArrowLeft' })
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['a'])
  })
  it('keyboard Home', async () => {
    const w = mount(KitSegmented, { props: { modelValue: 'c', options: opts, label: 'Choice' } })
    await w.findAll('button').at(2)!.trigger('keydown', { key: 'Home' })
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['a'])
  })
  it('keyboard End', async () => {
    const w = mount(KitSegmented, { props: { modelValue: 'a', options: opts, label: 'Choice' } })
    await w.findAll('button').at(0)!.trigger('keydown', { key: 'End' })
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['c'])
  })
  // W5 review #7: the sliding pill was display:none and never painted.
  it('renders no hidden pill element', () => {
    const w = mount(KitSegmented, { props: { modelValue: 'a', options: opts, label: 'Choice' } })
    expect(w.find('.kit-segmented__pill').exists()).toBe(false)
    expect(w.findAll('button')).toHaveLength(3)
  })
})

