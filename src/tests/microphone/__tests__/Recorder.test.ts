import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import Recorder from '../Recorder.vue'

// These specs drive the component's real MediaRecorder and rAF loop; on a
// loaded host the default 5 s wall clock expires first (TestTimeoutError, not a
// bad assertion). No assertion is relaxed by this.
vi.setConfig({ testTimeout: 30_000 })

const close = vi.fn(async () => undefined)

class FakeAnalyser {
  fftSize = 1024
  connect = vi.fn()
  disconnect = vi.fn()
  getByteTimeDomainData(arr: Uint8Array) {
    arr.fill(128)
  }
}

class FakeAudioContext {
  state = 'running'
  currentTime = 0
  sampleRate = 48000
  destination = {}
  close = close
  createAnalyser() {
    return new FakeAnalyser()
  }
  createMediaStreamSource() {
    return { connect() {}, disconnect() {} }
  }
  async resume() {}
}

class FakeMediaRecorder {
  static isTypeSupported = () => true
  state = 'inactive'
  mimeType = 'audio/webm'
  ondataavailable: ((event: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  constructor(stream: MediaStream, options?: { mimeType?: string }) {
    void stream
    void options
  }
  start() {
    this.state = 'recording'
  }
  stop() {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob(['x'], { type: 'audio/webm' }) })
    this.onstop?.()
  }
}

function fakeStream(): MediaStream {
  return {
    getAudioTracks: () => [],
    getTracks: () => [],
    getVideoTracks: () => [],
    addEventListener: vi.fn(),
  } as unknown as MediaStream
}

describe('Recorder', () => {
  beforeEach(() => {
    close.mockClear()
    vi.stubGlobal('AudioContext', FakeAudioContext)
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder)
    vi.stubGlobal(
      'requestAnimationFrame',
      (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 0) as unknown as number,
    )
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(() => 'blob:take'),
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  // One AudioContext per recording would exhaust Chromium's ~6-context page
  // cap, so the take's context must be closed on stop.
  it('closes the live AudioContext when the recording stops', async () => {
    const wrapper = mountWithPlugins(Recorder, { props: { stream: fakeStream() } })
    await wrapper.get('[data-testid="record-button"]').trigger('click')
    expect(close).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="stop-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 20))
    expect(close).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('closes the live AudioContext on unmount', async () => {
    const wrapper = mountWithPlugins(Recorder, { props: { stream: fakeStream() } })
    await wrapper.get('[data-testid="record-button"]').trigger('click')
    expect(close).not.toHaveBeenCalled()

    wrapper.unmount()
    await new Promise((r) => setTimeout(r, 20))
    expect(close).toHaveBeenCalledTimes(1)
  })

  // A second take must not inherit the first take's context.
  it('closes the previous context before opening a new take', async () => {
    const wrapper = mountWithPlugins(Recorder, { props: { stream: fakeStream() } })
    await wrapper.get('[data-testid="record-button"]').trigger('click')
    await wrapper.get('[data-testid="stop-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 20))
    expect(close).toHaveBeenCalledTimes(1)

    await wrapper.get('[data-testid="record-button"]').trigger('click')
    await wrapper.get('[data-testid="stop-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 20))
    expect(close).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  // M2-audio: unmount while recording must stop the recorder, disconnect the
  // live graph and close its owned context — and the late onstop must not
  // mint a take into the dead component.
  it('disconnects the live graph and creates no take when unmounted mid-recording', async () => {
    const sourceDisconnect = vi.fn()
    const analyserDisconnect = vi.fn()
    class TrackingContext extends FakeAudioContext {
      override createAnalyser() {
        return {
          fftSize: 1024,
          connect: vi.fn(),
          disconnect: analyserDisconnect,
          getByteTimeDomainData(arr: Uint8Array) {
            arr.fill(128)
          },
        }
      }
      override createMediaStreamSource() {
        return { connect: vi.fn(), disconnect: sourceDisconnect }
      }
    }
    vi.stubGlobal('AudioContext', TrackingContext)
    const createUrl = vi.fn(() => 'blob:late')
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createUrl,
    })

    const wrapper = mountWithPlugins(Recorder, { props: { stream: fakeStream() } })
    await wrapper.get('[data-testid="record-button"]').trigger('click')
    wrapper.unmount()
    await new Promise((r) => setTimeout(r, 20))

    expect(sourceDisconnect).toHaveBeenCalled()
    expect(analyserDisconnect).toHaveBeenCalled()
    expect(close).toHaveBeenCalledTimes(1)
    expect(createUrl).not.toHaveBeenCalled()
  })

  // M2-audio (touchFirst): the phone record→play-back flow is one column of
  // large targets with the tap-hint copy; without the prop it is the desktop row.
  it('touchFirst renders the phone column with hints and lg targets', async () => {
    const wrapper = mountWithPlugins(Recorder, {
      props: { stream: fakeStream(), touchFirst: true },
    })
    expect(wrapper.get('.recorder__touch-hint').text()).toContain('Tap Record')
    expect(wrapper.find('[data-testid="record-button"]').classes()).toContain('kit-button--lg')

    await wrapper.get('[data-testid="record-button"]').trigger('click')
    await wrapper.get('[data-testid="stop-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 20))
    expect(wrapper.find('[data-testid="play-button"]').classes()).toContain('kit-button--lg')
    expect(wrapper.get('.recorder__touch-hint').text()).toContain('Tap Play to listen back')
    wrapper.unmount()
  })

  it('without touchFirst the recorder is the desktop row', async () => {
    const wrapper = mountWithPlugins(Recorder, { props: { stream: fakeStream() } })
    expect(wrapper.find('.recorder__touch-hint').exists()).toBe(false)
    expect(wrapper.find('[data-testid="record-button"]').classes()).toContain('kit-button--sm')
    wrapper.unmount()
  })
})
