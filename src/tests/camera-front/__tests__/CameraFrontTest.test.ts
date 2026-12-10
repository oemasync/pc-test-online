import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'

import { mountWithPlugins } from '@/test-utils/mount'
import CameraFrontTest from '../CameraFrontTest.vue'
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
    focusMode?: string[]
  } = {},
) {
  const track = {
    kind: 'video',
    label: 'Front Camera',
    readyState: 'live',
    muted: false,
    enabled: true,
    getSettings: () => ({
      width: 1280,
      height: 720,
      frameRate: 30,
      aspectRatio: 16 / 9,
      facingMode: 'user',
      deviceId: 'cam-1',
      groupId: 'group-1',
    }),
    getCapabilities: () => ({
      width: { min: 320, max: 3840 },
      height: { min: 240, max: 2160 },
      frameRate: { min: 15, max: 60 },
      ...(options.focusMode ? { focusMode: options.focusMode } : {}),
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
      (options.devices ?? [{ deviceId: 'cam-1', label: 'Front Camera' }]).map((d) => ({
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

describe('CameraFrontTest (phone camera engine)', () => {
  beforeEach(() => {
    i18n.global.locale.value = 'en'
    installVideo()
    installCtx()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows the front-camera permission prompt with its own copy', () => {
    installMedia({ devices: [] })
    const wrapper = mountWithPlugins(CameraFrontTest)
    const empty = wrapper.get('.kit-empty')
    expect(empty.text()).toContain('Allow camera access')
    expect(wrapper.find('[data-testid="allow-camera-button"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('requests the user facing mode as an ideal constraint', async () => {
    const { md } = installMedia()
    const wrapper = mountWithPlugins(CameraFrontTest)
    await openCamera(wrapper)
    const last = md.getUserMedia.mock.calls[md.getUserMedia.mock.calls.length - 1]?.[0] as
      { video?: { facingMode?: { ideal?: string } } } | undefined
    expect(last?.video?.facingMode?.ideal).toBe('user')
    wrapper.unmount()
  })

  // The disabled snapshot button names the reason in THIS module's locale —
  // before the camera runs, and without leaking the desktop webcam copy.
  it('names the disabled snapshot reason with the module copy', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    installMedia()
    const wrapper = mountWithPlugins(CameraFrontTest)
    const button = wrapper.get('[data-testid="snapshot-button"]')
    expect(button.attributes('disabled')).toBeDefined()
    expect(button.attributes('aria-label')).toContain('available once the camera is running')
    expect(button.attributes('aria-label')).not.toBe('tests.camera-front.snapshotDisabled')
    wrapper.unmount()
  })

  it('mirrors the preview by default for the front camera', async () => {
    installMedia()
    const wrapper = mountWithPlugins(CameraFrontTest)
    await openCamera(wrapper)
    expect(wrapper.get('video').classes()).toContain('cam__video--mirror')
    wrapper.unmount()
  })

  // Item 4/13: the front preview is mirrored, but the saved snapshot must not
  // be — the mirror is a display-only affordance. The capture must take the
  // plain branch: no translate/scale on the snapshot context at all.
  it('does not mirror the snapshot even though the preview is mirrored', async () => {
    installMedia()
    const contexts: Array<{
      translate: ReturnType<typeof vi.fn>
      scale: ReturnType<typeof vi.fn>
      save: ReturnType<typeof vi.fn>
      restore: ReturnType<typeof vi.fn>
    }> = []
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: vi.fn(() => {
        const ctx = {
          drawImage: vi.fn(),
          save: vi.fn(),
          restore: vi.fn(),
          translate: vi.fn(),
          scale: vi.fn(),
          getImageData: vi.fn(() => ({
            data: new Uint8ClampedArray(160 * 90 * 4).fill(90),
          })),
        }
        contexts.push(ctx)
        return ctx
      }),
    })
    const wrapper = mountWithPlugins(CameraFrontTest)
    await openCamera(wrapper)
    expect(wrapper.get('video').classes()).toContain('cam__video--mirror')
    await wrapper.get('[data-testid="snapshot-button"]').trigger('click')
    await flushPromises()
    // The phone snapshot preview is shown with Download/Discard.
    expect(wrapper.find('[data-testid="snapshot-download"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="snapshot-discard"]').exists()).toBe(true)
    // No context ever received the mirror transform.
    for (const ctx of contexts) {
      expect(ctx.translate).not.toHaveBeenCalled()
      expect(ctx.scale).not.toHaveBeenCalled()
      expect(ctx.save).not.toHaveBeenCalled()
    }
    wrapper.unmount()
  })

  // Item 3: camera-front never shows a lens picker, even with several cameras,
  // so it cannot switch to a back lens.
  it('never shows a lens picker for the front camera', async () => {
    installMedia({
      devices: [
        { deviceId: 'cam-1', label: 'Front Camera' },
        { deviceId: 'cam-back-1', label: 'Back Camera' },
      ],
    })
    const wrapper = mountWithPlugins(CameraFrontTest)
    await openCamera(wrapper)
    expect(wrapper.find('[data-testid="camera-select"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows the front prompt and no desktop readings panel', async () => {
    installMedia()
    const wrapper = mountWithPlugins(CameraFrontTest)
    await openCamera(wrapper)
    expect(wrapper.get('.cam__prompt').text()).toBe('Can you see yourself clearly?')
    // The phone modules render their own HUD, not the desktop readings tiles.
    expect(wrapper.text()).not.toContain('Measured FPS')
    wrapper.unmount()
  })

  it('offers tap-to-focus only when the track reports a focus mode', async () => {
    installMedia({ focusMode: ['single-shot'] })
    const wrapper = mountWithPlugins(CameraFrontTest)
    await openCamera(wrapper)
    expect(wrapper.find('.cam__focus-hint').exists()).toBe(true)
    await wrapper.get('video').trigger('click')
    await flushPromises()
    wrapper.unmount()
  })

  it('hides the focus hint when the track cannot focus', async () => {
    installMedia()
    const wrapper = mountWithPlugins(CameraFrontTest)
    await openCamera(wrapper)
    expect(wrapper.find('.cam__focus-hint').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows the no-front-camera empty state, not an error, when none exists', async () => {
    installMedia({ devices: [], error: Object.assign(new Error('x'), { name: 'NotFoundError' }) })
    const wrapper = mountWithPlugins(CameraFrontTest)
    await flushPromises()
    await wrapper.get('[data-testid="allow-camera-button"]').trigger('click')
    await flushPromises()
    await new Promise((r) => setTimeout(r, 60))
    expect(wrapper.text()).toContain('No front camera found')
    wrapper.unmount()
  })

  it('records the tested device id in the result details', async () => {
    installMedia()
    const wrapper = mountWithPlugins(CameraFrontTest)
    await openCamera(wrapper)
    // TestLayout publishes `details` to the store on a verdict; the phone
    // modules have no suggestion, so record a Pass to flush the details through.
    await wrapper.get('[data-testid="pass-button"]').trigger('click')
    await flushPromises()
    const details = getAllResults()['camera-front']?.details ?? {}
    expect(details.testedDevices).toBe('cam-1')
    wrapper.unmount()
  })

  it('stops the track on unmount', async () => {
    const { track } = installMedia()
    const wrapper = mountWithPlugins(CameraFrontTest)
    await openCamera(wrapper)
    wrapper.unmount()
    await flushPromises()
    expect(track.stop).toHaveBeenCalled()
  })
})
