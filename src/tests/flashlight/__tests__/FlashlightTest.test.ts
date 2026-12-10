import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

import { mountWithPlugins } from '@/test-utils/mount'
import FlashlightTest from '../FlashlightTest.vue'
import { i18n } from '@/i18n'
import { getAllResults } from '@/core/results'

vi.setConfig({ testTimeout: 30_000 })

function installMedia(
  options: {
    error?: Error
    torch?: boolean
    applyRejects?: boolean
  } = {},
) {
  const track = {
    kind: 'video',
    label: 'Back Camera',
    readyState: 'live',
    muted: false,
    enabled: true,
    getSettings: () => ({
      width: 1280,
      height: 720,
      facingMode: 'environment',
      deviceId: 'cam-back-1',
    }),
    getCapabilities: () => (options.torch === false ? {} : { torch: true }),
    applyConstraints: vi.fn<(constraints: MediaTrackConstraints) => Promise<void>>(
      options.applyRejects
        ? () => Promise.reject(Object.assign(new Error('no'), { name: 'OverconstrainedError' }))
        : () => Promise.resolve(undefined),
    ),
    stop: vi.fn(),
    addEventListener: vi.fn(),
  }
  const stream = {
    getVideoTracks: () => [track],
    getTracks: () => [track],
    getAudioTracks: () => [],
    addEventListener: vi.fn(),
  }
  const md = {
    getUserMedia: vi.fn((constraints?: MediaStreamConstraints) => {
      void constraints
      if (options.error) return Promise.reject(options.error)
      return Promise.resolve(stream)
    }),
    enumerateDevices: vi.fn().mockResolvedValue([]),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    writable: true,
    value: md,
  })
  return { stream, track, md }
}

async function open(wrapper: ReturnType<typeof mountWithPlugins>): Promise<void> {
  await flushPromises()
  await wrapper.get('[data-testid="allow-flashlight-button"]').trigger('click')
  await flushPromises()
  await new Promise((r) => setTimeout(r, 50))
  await flushPromises()
}

describe('FlashlightTest', () => {
  beforeEach(() => {
    i18n.global.locale.value = 'en'
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows the permission prompt before access', () => {
    installMedia()
    const wrapper = mountWithPlugins(FlashlightTest)
    expect(wrapper.get('.kit-empty').text()).toContain('Allow camera access')
    expect(wrapper.find('[data-testid="allow-flashlight-button"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('shows the Unavailable state when the track has no torch capability', async () => {
    installMedia({ torch: false })
    const wrapper = mountWithPlugins(FlashlightTest)
    await open(wrapper)
    expect(wrapper.text()).toContain("This browser can't control the flashlight")
    expect(wrapper.find('[data-testid="torch-toggle"]').exists()).toBe(false)
    // Unavailable, not an error: the pass control is not blocked by a failure.
    expect(getAllResults().flashlight?.status).not.toBe('failed')
    wrapper.unmount()
  })

  // Item 1: a missing back camera (not-found) is Unavailable, never a blank
  // stage or an error.
  it('shows Unavailable (not an error) when no back camera exists', async () => {
    installMedia({ error: Object.assign(new Error('no camera'), { name: 'NotFoundError' }) })
    const wrapper = mountWithPlugins(FlashlightTest)
    await open(wrapper)
    expect(wrapper.text()).toContain("This browser can't control the flashlight")
    expect(wrapper.find('[data-testid="torch-toggle"]').exists()).toBe(false)
    expect(wrapper.find('.kit-callout--danger').exists()).toBe(false)
    expect(getAllResults().flashlight?.status).not.toBe('failed')
    wrapper.unmount()
  })

  // Item 6/13: leaving mid-blink turns the torch off and stops the track, and
  // the blink loop settles instead of leaking a pending promise: after
  // unmount + a full pattern's worth of time, no further torch calls arrive.
  it('turns the torch off and stops the track when leaving mid-blink', async () => {
    const { track } = installMedia()
    const wrapper = mountWithPlugins(FlashlightTest)
    await open(wrapper)
    await wrapper.get('[data-testid="torch-blink"]').trigger('click')
    // Unmount partway through the blink pattern.
    await new Promise((r) => setTimeout(r, 250))
    wrapper.unmount()
    await flushPromises()
    // The torch was switched off and the track stopped on leave.
    const calls = track.applyConstraints.mock.calls.map(
      (c) => (c[0] as { advanced: { torch: boolean }[] }).advanced[0]!.torch,
    )
    expect(calls).toContain(false)
    expect(track.stop).toHaveBeenCalled()
    const countAtUnmount = track.applyConstraints.mock.calls.length
    await new Promise((r) => setTimeout(r, 900))
    expect(track.applyConstraints.mock.calls.length).toBe(countAtUnmount)
  })

  // Item 6: a refused on-phase during blink must not unlock Pass.
  it('does not unlock Pass when the blink on-phase is refused', async () => {
    installMedia({ applyRejects: true })
    const wrapper = mountWithPlugins(FlashlightTest)
    await open(wrapper)
    await wrapper.get('[data-testid="torch-blink"]').trigger('click')
    await new Promise((r) => setTimeout(r, 1000))
    await flushPromises()
    expect(getAllResults().flashlight?.status).not.toBe('passed')
    wrapper.unmount()
  })

  it('offers the On/Off toggle and records that it lit', async () => {
    const { track } = installMedia()
    const wrapper = mountWithPlugins(FlashlightTest)
    await open(wrapper)
    const toggle = wrapper.get('[data-testid="torch-toggle"]')
    expect(toggle.attributes('aria-pressed')).toBe('false')
    await toggle.trigger('click')
    await flushPromises()
    expect(track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ torch: true }] })
    expect(wrapper.get('[data-testid="torch-toggle"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('.torch__hint').text()).toContain('The flashlight is on')
    wrapper.unmount()
  })

  it('turns the torch off again on a second toggle', async () => {
    const { track } = installMedia()
    const wrapper = mountWithPlugins(FlashlightTest)
    await open(wrapper)
    await wrapper.get('[data-testid="torch-toggle"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="torch-toggle"]').trigger('click')
    await flushPromises()
    expect(track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ torch: false }] })
    expect(wrapper.get('[data-testid="torch-toggle"]').attributes('aria-pressed')).toBe('false')
    wrapper.unmount()
  })

  it('runs the blink pattern and leaves the torch off', async () => {
    const { track } = installMedia()
    const wrapper = mountWithPlugins(FlashlightTest)
    await open(wrapper)
    await wrapper.get('[data-testid="torch-blink"]').trigger('click')
    // Blink is 4 phases of 200ms; wait it out.
    await new Promise((r) => setTimeout(r, 1000))
    await flushPromises()
    const calls = track.applyConstraints.mock.calls.map(
      (c) => (c[0] as { advanced: { torch: boolean }[] }).advanced[0]!.torch,
    )
    // The pattern starts on and ends off.
    expect(calls[0]).toBe(true)
    expect(calls[calls.length - 1]).toBe(false)
    expect(wrapper.get('[data-testid="torch-toggle"]').attributes('aria-pressed')).toBe('false')
    wrapper.unmount()
  })

  it('does not crash when applyConstraints rejects', async () => {
    installMedia({ applyRejects: true })
    const wrapper = mountWithPlugins(FlashlightTest)
    await open(wrapper)
    await wrapper.get('[data-testid="torch-toggle"]').trigger('click')
    await flushPromises()
    // The torch did not turn on, but the page is not an error state.
    expect(wrapper.get('[data-testid="torch-toggle"]').attributes('aria-pressed')).toBe('false')
    wrapper.unmount()
  })

  it('stops the track on unmount', async () => {
    const { track } = installMedia()
    const wrapper = mountWithPlugins(FlashlightTest)
    await open(wrapper)
    wrapper.unmount()
    await flushPromises()
    expect(track.stop).toHaveBeenCalled()
  })
})
