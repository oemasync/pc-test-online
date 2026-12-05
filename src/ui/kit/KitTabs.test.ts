import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KitTabs from './KitTabs.vue'

describe('KitTabs', () => {
  const tabs = [
    { value: 'a', label: 'A' },
    { value: 'b', label: 'B' },
  ]
  it('renders tabs', () => {
    const w = mount(KitTabs, { props: { modelValue: 'a', tabs, label: 'Views' } })
    expect(w.text()).toContain('A')
    expect(w.text()).toContain('B')
  })
  it('aria-selected', () => {
    const w = mount(KitTabs, { props: { modelValue: 'a', tabs, label: 'Views' } })
    expect(w.find('[role="tab"][aria-selected="true"]').text()).toContain('A')
  })
  it('click selects', async () => {
    const w = mount(KitTabs, { props: { modelValue: 'a', tabs, label: 'Views' } })
    await w.findAll('[role="tab"]').at(1)!.trigger('click')
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['b'])
  })
  it('moves on ArrowRight', async () => {
    const w = mount(KitTabs, { props: { modelValue: 'a', tabs, label: 'Views' } })
    await w.find('[role="tab"]').trigger('keydown', { key: 'ArrowRight' })
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['b'])
  })
  it('moves on ArrowLeft', async () => {
    const w = mount(KitTabs, { props: { modelValue: 'b', tabs, label: 'Views' } })
    await w.findAll('[role="tab"]').at(1)!.trigger('keydown', { key: 'ArrowLeft' })
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['a'])
  })
  it('Home/End', async () => {
    const w = mount(KitTabs, { props: { modelValue: 'b', tabs, label: 'Views' } })
    await w.findAll('[role="tab"]').at(1)!.trigger('keydown', { key: 'Home' })
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['a'])
  })
  it('panel slot', () => {
    const w = mount(KitTabs, {
      props: { modelValue: 'a', tabs, label: 'Views' },
      slots: { panel: 'Panel' },
    })
    expect(w.text()).toContain('Panel')
  })
  // F1: the row scrolls at narrow widths; the fade only appears while it
  // overflows, and a keyboard move scrolls the focused tab into view.
  it('marks the list scrollable only when the row overflows', async () => {
    const w = mount(KitTabs, {
      props: { modelValue: 'a', tabs, label: 'Views' },
      attachTo: document.body,
    })
    const list = w.get('.kit-tabs__list').element as HTMLElement
    Object.defineProperty(list, 'scrollWidth', { configurable: true, value: 600 })
    Object.defineProperty(list, 'clientWidth', { configurable: true, value: 300 })
    await w.get('.kit-tabs__list').trigger('scroll')
    expect(w.get('.kit-tabs__list').classes()).toContain('is-scrollable')
    Object.defineProperty(list, 'scrollWidth', { configurable: true, value: 300 })
    await w.get('.kit-tabs__list').trigger('scroll')
    expect(w.get('.kit-tabs__list').classes()).not.toContain('is-scrollable')
    w.unmount()
  })
  it('scrolls the focused tab into view on a keyboard move', async () => {
    const w = mount(KitTabs, {
      props: { modelValue: 'a', tabs, label: 'Views' },
      attachTo: document.body,
    })
    const btn = w.findAll('[role="tab"]').at(1)!.element as HTMLElement
    const seen: string[] = []
    btn.scrollIntoView = (arg?: boolean | ScrollIntoViewOptions) => {
      seen.push(typeof arg === 'object' && arg ? (arg.inline ?? '') : String(arg))
    }
    await w.find('[role="tab"]').trigger('keydown', { key: 'ArrowRight' })
    expect(seen).toContain('nearest')
    w.unmount()
  })
  // W5 review #7: the active-tab underline span was display:none and never painted.
  it('renders no hidden underline element', () => {
    const w = mount(KitTabs, { props: { modelValue: 'a', tabs, label: 'Views' } })
    expect(w.find('.kit-tabs__underline').exists()).toBe(false)
  })
})
