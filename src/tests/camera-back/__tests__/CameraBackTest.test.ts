import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

import { mountWithPlugins } from '@/test-utils/mount'
import CameraBackTest from '../CameraBackTest.vue'
import { i18n } from '@/i18n'
import { getAllResults } from '@/core/results'

vi.setConfig({ testTimeout: 30_000 })

function installCtx(pixel = 90): void {
  Object.defineProperty(HTMLCanvasElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => 640,
  })
  Object.defineProperty(HTMLCanvasElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => 360,
  })
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: vi.fn(() => ({
      drawImage: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      getImageData: vi.fn(() => ({
        data: new Uint8ClampedArray(160 * 90 * 4).fill(pixel),
      })),
    })),
  })
}

function installVideo(): void {
  Object.defineProperty(HTMLVideoElement.prototype, 'play', {
    configurable: true,
    writable: true,
    value: vi.fn().mockResolvedValue(undefined),
  })
  Object.defineProperty(HTMLVideoElement.prototype, 'srcObject', {
    configurable: true,
    writable: true,
    value: null,
  })
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', {
    configurable: true,
    value: 1280,
  })
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', {
    configurable: true,
    value: 720,
  })
  Object.defineProperty(HTMLVideoElement.prototype, 'requestVideoFrameCallback', {
    configurable: true,
    writable: true,
    value: vi.fn((cb: (now: number) => void) => setTimeout(() => cb(performance.now()), 16)),
  })
  Object.defineProperty(HTMLVideoElement.prototype, 'cancelVideoFrameCallback', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  })
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(() => 'blob:snap'),
  })
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  })
  Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
    configurable: true,
    writable: true,
    value: vi.fn((cb: (b: Blob) => void) => cb(new Blob(['x'], { type: 'image/png' }))),
  })
}

function installMedia(
  options: {
    devices?: Array<{ deviceId: string; label: string }>
    error?: Error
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
      frameRate: 30,
      aspectRatio: 16 / 9,
      facingMode: 'environment',
      deviceId: 'cam-back-1',
      groupId: 'group-1',
    }),
    getCapabilities: () => ({
      width: { min: 320, max: 3840 },
      height: { min: 240, max: 2160 },
      frameRate: { min: 15, max: 60 },
    }),
    applyConstraints: vi.fn().mockResolvedValue(undefined),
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
    enumerateDevices: vi.fn().mockResolvedValue(
      (options.devices ?? [{ deviceId: 'cam-back-1', label: 'Back Camera' }]).map((d) => ({
        deviceId: d.deviceId,
        label: d.label,
        kind: 'videoinput',
        groupId: 'group-1',
      })),
    ),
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

async function openCamera(wrapper: ReturnType<typeof mountWithPlugins>): Promise<void> {
  await flushPromises()
  await wrapper.get('[data-testid="allow-camera-button"]').trigger('click')
  await flushPromises()
  await new Promise((r) => setTimeout(r, 250))
  await flushPromises()
}

describe('CameraBackTest (phone camera engine)', () => {
  beforeEach(() => {
    i18n.global.locale.value = 'en'
    installVideo()
    installCtx()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('requests the environment facing mode as an ideal constraint', async () => {
    const { md } = installMedia()
    const wrapper = mountWithPlugins(CameraBackTest)
    await openCamera(wrapper)
    const last = md.getUserMedia.mock.calls[md.getUserMedia.mock.calls.length - 1]?.[0] as
      { video?: { facingMode?: { ideal?: string } } } | undefined
    expect(last?.video?.facingMode?.ideal).toBe('environment')
    wrapper.unmount()
  })

  it('does not mirror the preview by default for the back camera', async () => {
    installMedia()
    const wrapper = mountWithPlugins(CameraBackTest)
    await openCamera(wrapper)
    expect(wrapper.get('video').classes()).not.toContain('cam__video--mirror')
    wrapper.unmount()
  })

  it('shows the back-camera prompt', async () => {
    installMedia()
    const wrapper = mountWithPlugins(CameraBackTest)
    await openCamera(wrapper)
    expect(wrapper.get('.cam__prompt').text()).toBe(
      'Point at something across the room: is it sharp?',
    )
    wrapper.unmount()
  })

  it('shows a lens picker when the phone exposes several back cameras', async () => {
    installMedia({
      devices: [
        { deviceId: 'cam-back-1', label: 'Back Camera' },
        { deviceId: 'cam-back-2', label: 'Ultra Wide' },
      ],
    })
    const wrapper = mountWithPlugins(CameraBackTest)
    await openCamera(wrapper)
    expect(wrapper.find('[data-testid="camera-select"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('shows the no-back-camera empty state, not an error, when none exists', async () => {
    installMedia({ devices: [], error: Object.assign(new Error('x'), { name: 'NotFoundError' }) })
    const wrapper = mountWithPlugins(CameraBackTest)
    await flushPromises()
    await wrapper.get('[data-testid="allow-camera-button"]').trigger('click')
    await flushPromises()
    await new Promise((r) => setTimeout(r, 60))
    expect(wrapper.text()).toContain('No back camera found')
    wrapper.unmount()
  })

  it('records the tested device id in the result details', async () => {
    installMedia()
    const wrapper = mountWithPlugins(CameraBackTest)
    await openCamera(wrapper)
    // TestLayout publishes `details` to the store on a verdict; record a Pass.
    await wrapper.get('[data-testid="pass-button"]').trigger('click')
    await flushPromises()
    const details = getAllResults()['camera-back']?.details ?? {}
    expect(details.testedDevices).toBe('cam-back-1')
    wrapper.unmount()
  })

  it('stops the track on unmount', async () => {
    const { track } = installMedia()
    const wrapper = mountWithPlugins(CameraBackTest)
    await openCamera(wrapper)
    wrapper.unmount()
    await flushPromises()
    expect(track.stop).toHaveBeenCalled()
  })
})
