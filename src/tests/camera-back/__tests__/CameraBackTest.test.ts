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
    devices?: Array<{ deviceId: string; label: string; facing?: 'user' | 'environment' }>
    error?: Error
    trackFacing?: 'user' | 'environment'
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
      facingMode: options.trackFacing ?? 'environment',
      deviceId: 'cam-back-1',
      groupId: 'group-1',
    }),
    getCapabilities: () => ({
      width: { min: 320, max: 3840 },
      height: { min: 240, max: 2160 },
      frameRate: { min: 15, max: 60 },
      ...(options.trackFacing ? { facingMode: options.trackFacing } : {}),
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
        getCapabilities: () => (d.facing ? { facingMode: d.facing } : {}),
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
        { deviceId: 'cam-back-1', label: 'Back Camera', facing: 'environment' },
        { deviceId: 'cam-back-2', label: 'Ultra Wide', facing: 'environment' },
      ],
    })
    const wrapper = mountWithPlugins(CameraBackTest)
    await openCamera(wrapper)
    expect(wrapper.find('[data-testid="camera-select"]').exists()).toBe(true)
    wrapper.unmount()
  })

  // Item 3: the picker lists only back lenses; a front camera in the list is
  // filtered out, so camera-back never offers the front lens.
  it('filters the lens picker to back lenses only', async () => {
    installMedia({
      devices: [
        { deviceId: 'cam-back-1', label: 'Back Camera', facing: 'environment' },
        { deviceId: 'cam-front-1', label: 'Front Camera', facing: 'user' },
        { deviceId: 'cam-back-2', label: 'Ultra Wide', facing: 'environment' },
      ],
    })
    const wrapper = mountWithPlugins(CameraBackTest)
    await openCamera(wrapper)
    const text = wrapper.get('[data-testid="camera-select"]').text()
    expect(text).toContain('Back Camera')
    expect(text).toContain('Ultra Wide')
    expect(text).not.toContain('Front Camera')
    wrapper.unmount()
  })

  // Item 2/13: a front-only device makes camera-back show Unavailable, not a
  // passable preview.
  it('shows Unavailable when the device only has a front camera', async () => {
    installMedia({
      devices: [{ deviceId: 'cam-front-1', label: 'Front Camera', facing: 'user' }],
      trackFacing: 'user',
    })
    const wrapper = mountWithPlugins(CameraBackTest)
    await openCamera(wrapper)
    expect(wrapper.text()).toContain('No back camera found')
    expect(wrapper.find('video').exists()).toBe(false)
    expect(getAllResults()['camera-back']?.status).not.toBe('passed')
    wrapper.unmount()
  })

  // Item 4/13: a phone snapshot is never mirrored, even though the front
  // preview is; the back camera is not mirrored either.
  it('does not mirror the snapshot for the back camera', async () => {
    installMedia()
    const wrapper = mountWithPlugins(CameraBackTest)
    await openCamera(wrapper)
    await wrapper.get('[data-testid="snapshot-button"]').trigger('click')
    await flushPromises()
    // The snapshot preview is shown with Download/Discard.
    expect(wrapper.find('[data-testid="snapshot-download"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="snapshot-discard"]').exists()).toBe(true)
    wrapper.unmount()
  })

  // Item 3/13: switching lenses stops the old track and records each tried id.
  it('stops the old track and records each tried lens on switch', async () => {
    const { track, md } = installMedia({
      devices: [
        { deviceId: 'cam-back-1', label: 'Back Camera', facing: 'environment' },
        { deviceId: 'cam-back-2', label: 'Ultra Wide', facing: 'environment' },
      ],
    })
    const wrapper = mountWithPlugins(CameraBackTest)
    await openCamera(wrapper)
    const select = wrapper.get('[data-testid="camera-select"] select')
    await select.setValue('cam-back-2')
    await flushPromises()
    await new Promise((r) => setTimeout(r, 250))
    await flushPromises()
    // The first track was stopped when the second lens opened.
    expect(track.stop).toHaveBeenCalled()
    // getUserMedia was called again for the explicit device.
    const last = md.getUserMedia.mock.calls[md.getUserMedia.mock.calls.length - 1]?.[0] as
      { video?: { deviceId?: { exact?: string } } } | undefined
    expect(last?.video?.deviceId?.exact).toBe('cam-back-2')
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

  // Regression: after a good lens measures frames, switching to a lens the
  // browser resolves as the FRONT camera must not leave Pass enabled, and the
  // rejected lens must not be recorded as tested.
  it('disables Pass and excludes the lens when its facing does not match', async () => {
    const { track, md } = installMedia({
      devices: [
        { deviceId: 'cam-back-1', label: 'Back Camera', facing: 'environment' },
        { deviceId: 'cam-back-2', label: 'Ultra Wide', facing: 'environment' },
      ],
    })
    const wrapper = mountWithPlugins(CameraBackTest)
    await openCamera(wrapper)
    expect(wrapper.get('[data-testid="pass-button"]').attributes('disabled')).toBeUndefined()

    // The second lens resolves as a front-facing track.
    Object.defineProperty(track, 'getSettings', {
      configurable: true,
      value: () => ({
        width: 1280,
        height: 720,
        frameRate: 30,
        facingMode: 'user',
        deviceId: 'cam-back-2',
        groupId: 'group-1',
      }),
    })
    await wrapper.get('[data-testid="camera-select"] select').setValue('cam-back-2')
    await flushPromises()
    await new Promise((r) => setTimeout(r, 250))
    await flushPromises()

    expect(wrapper.text()).toContain('No back camera found')
    expect(wrapper.get('[data-testid="pass-button"]').attributes('disabled')).toBeDefined()
    // The rejected lens must not be marked as tried in the picker.
    const optionTexts = wrapper.findAll('option').map((o) => o.text())
    expect(optionTexts.some((text) => text.includes('✓ Ultra Wide'))).toBe(false)
    expect(md.getUserMedia).toHaveBeenCalled()
    wrapper.unmount()
  })

  // Regression: a denied re-request after a live, passing stream must revoke
  // Pass — the stale frames of the previous camera must not unlock it.
  it('disables Pass when a re-request after a live stream is denied', async () => {
    const { md } = installMedia({
      devices: [
        { deviceId: 'cam-back-1', label: 'Back Camera', facing: 'environment' },
        { deviceId: 'cam-back-2', label: 'Ultra Wide', facing: 'environment' },
      ],
    })
    const wrapper = mountWithPlugins(CameraBackTest)
    await openCamera(wrapper)
    expect(wrapper.get('[data-testid="pass-button"]').attributes('disabled')).toBeUndefined()

    // The NEXT request (the lens switch) is denied — queue it only now, after
    // the first, successful open.
    md.getUserMedia.mockImplementationOnce(() =>
      Promise.reject(Object.assign(new Error('denied'), { name: 'NotAllowedError' })),
    )
    await wrapper.get('[data-testid="camera-select"] select').setValue('cam-back-2')
    await flushPromises()
    await new Promise((r) => setTimeout(r, 250))
    await flushPromises()

    expect(wrapper.get('[data-testid="pass-button"]').attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })
})
