import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { i18n } from '@/i18n'
import { removeToast, showToast, useToasts } from '@/ui/toast'
import ToastHost from './ToastHost.vue'

function mountHost() {
  return mount(ToastHost, { global: { plugins: [i18n] } })
}

afterEach(() => {
  // Drain the module-level store so a test never inherits the previous toasts.
  for (const t of [...useToasts().value]) removeToast(t.id)
})

describe('ToastHost', () => {
  it('renders nothing while there are no toasts', () => {
    const wrapper = mountHost()
    expect(wrapper.findAll('.toast-host__item')).toHaveLength(0)
    expect(wrapper.get('.toast-host').attributes('aria-live')).toBe('polite')
  })

  it('shows a toast with its message and tone class', () => {
    showToast('Saved', 'success')
    const wrapper = mountHost()
    const items = wrapper.findAll('.toast-host__item')
    expect(items).toHaveLength(1)
    expect(items[0]!.text()).toContain('Saved')
    expect(items[0]!.classes()).toContain('toast-host__item--success')
  })

  it('defaults the tone class to info when none is given', () => {
    showToast('Plain')
    const wrapper = mountHost()
    expect(wrapper.get('.toast-host__item').classes()).toContain('toast-host__item--info')
  })

  it('the close button removes only its own toast', async () => {
    showToast('First')
    showToast('Second')
    const wrapper = mountHost()
    expect(wrapper.findAll('.toast-host__item')).toHaveLength(2)
    await wrapper.findAll('.toast-host__close')[0]!.trigger('click')
    expect(wrapper.findAll('.toast-host__item')).toHaveLength(1)
    expect(wrapper.get('.toast-host__item').text()).toContain('Second')
  })
})
