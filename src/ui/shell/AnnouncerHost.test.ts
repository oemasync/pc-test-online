import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { announce, resetAnnouncer, useAnnouncer } from './announcer'
import AnnouncerHost from './AnnouncerHost.vue'

afterEach(() => {
  resetAnnouncer()
})

describe('announcer', () => {
  it('publishes the message through the shared state', () => {
    const { message } = useAnnouncer()
    announce('Display: Passed')
    expect(message.value.text).toBe('Display: Passed')
    expect(message.value.id).toBe(1)
  })

  it('ignores an empty message', () => {
    const { message } = useAnnouncer()
    announce('')
    expect(message.value.text).toBe('')
    expect(message.value.id).toBe(0)
  })

  it('rate limits a burst to one announcement, latest message wins', () => {
    const { message } = useAnnouncer()
    announce('first')
    announce('second')
    announce('third')
    // still inside the window opened by the first message
    expect(message.value.text).toBe('first')
  })

  it('flush with nothing pending is a no-op and keeps the last message', async () => {
    const { message } = useAnnouncer()
    announce('Only')
    const id = message.value.id
    // Let the rate-limit timer fire with an empty queue: it must not clear or
    // re-emit the message that is already showing.
    await new Promise((r) => setTimeout(r, 1100))
    expect(message.value.text).toBe('Only')
    expect(message.value.id).toBe(id)
  })

  it('re-announces identical text with a fresh id', () => {
    const { message } = useAnnouncer()
    announce('Passed')
    const first = message.value.id
    // rewind the rate-limit window so the second call is not queued
    resetAnnouncer()
    announce('Passed')
    expect(message.value.text).toBe('Passed')
    expect(message.value.id).toBe(first + 1)
  })
})

describe('AnnouncerHost', () => {
  it('renders a polite, atomic live region', () => {
    announce('Skipped')
    const wrapper = mount(AnnouncerHost)
    const host = wrapper.element as HTMLElement
    expect(host.getAttribute('aria-live')).toBe('polite')
    expect(host.getAttribute('aria-atomic')).toBe('true')
    expect(wrapper.text()).toContain('Skipped')
  })
})
