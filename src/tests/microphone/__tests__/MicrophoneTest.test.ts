import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import MicrophoneTest from '../MicrophoneTest.vue'
import { i18n } from '@/i18n'
import { getAllResults } from '@/core/results'
import { useDeviceProfile } from '@/ui/shell/useDeviceProfile'

// These tests drive the component's real requestAnimationFrame loop and real
// timers. On a loaded host the default 5 s wall clock expires before the loop
// has ticked, which shows up as TestTimeoutError rather than a bad assertion.
// Give the suite headroom; no assertion is relaxed by this.
vi.setConfig({ testTimeout: 30_000 })

class FakeAnalyser {
  fftSize = 2048
  frequencyBinCount = 1024
  smoothingTimeConstant = 0.6
  connect = vi.fn()
  disconnect = vi.fn()
  getFloatTimeDomainData(arr: Float32Array) {
    for (let i = 0; i < arr.length; i += 1) arr[i] = Math.sin(i / 4) * 0.4
  }
  getByteFrequencyData(arr: Uint8Array) {
    for (let i = 0; i < arr.length; i += 1) arr[i] = 180
  }
}

const closeSpy = vi.fn()

class FakeAudioContext {
  state = 'running'
  currentTime = 0
  sampleRate = 48000
  baseLatency = 0.01
  destination = {}
  close = closeSpy
  createAnalyser() {
    return new FakeAnalyser()
  }
  createMediaStreamSource() {
    return { connect() {}, disconnect() {} }
  }
  async resume() {}
}

function fakeTrack(settings: Record<string, unknown> = {}) {
  return {
    kind: 'audio',
    label: 'Fake Mic',
    getSettings: () => ({
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: false,
      sampleRate: 48000,
      channelCount: 1,
      deviceId: 'mic1',
      groupId: 'grp-1',
      ...settings,
    }),
    stop: vi.fn(),
    addEventListener: vi.fn(),
  }
}

function fakeStream(settings: Record<string, unknown> = {}) {
  const track = fakeTrack(settings)
  return {
    getAudioTracks: () => [track],
    getTracks: () => [track],
    getVideoTracks: () => [],
    addEventListener: vi.fn(),
  } as unknown as MediaStream
}

function installMedia(
  options: {
    stream?: MediaStream
    devices?: Array<{ deviceId: string; label: string }>
    error?: Error
  } = {},
) {
  const stream = options.stream ?? fakeStream()
  const devices = options.devices ?? [{ deviceId: 'mic1', label: 'Fake Mic' }]
  const md = {
    getUserMedia: vi.fn(async () => {
      if (options.error) throw options.error
      return stream
    }),
    enumerateDevices: vi.fn(async () =>
      devices.map((d) => ({
        deviceId: d.deviceId,
        label: d.label,
        kind: 'audioinput',
        groupId: 'grp-1',
        toJSON: () => ({ ...d, kind: 'audioinput' }),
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
  vi.stubGlobal('AudioContext', FakeAudioContext)
  return md
}

describe('MicrophoneTest', () => {
  beforeEach(() => {
    closeSpy.mockClear()
    // M2-audio: the profile is module-level state; every case starts from
    // detection (desktop in happy-dom) unless it sets a profile itself.
    useDeviceProfile().setProfile(null)
    i18n.global.locale.value = 'en'
    vi.stubGlobal(
      'requestAnimationFrame',
      (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 0) as unknown as number,
    )
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('stops a stream acquired after unmount', async () => {
    let resolveGum: (s: unknown) => void = () => {}
    const gumPromise = new Promise((res) => {
      resolveGum = res
    })
    const late = fakeStream()
    const md = {
      getUserMedia: vi.fn().mockReturnValue(gumPromise),
      enumerateDevices: vi.fn().mockResolvedValue([]),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      writable: true,
      value: md,
    })
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1)
    const wrapper = mountWithPlugins(MicrophoneTest)
    await new Promise((r) => setTimeout(r, 0))
    await wrapper.get('[data-testid="allow-mic-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 0))
    const scheduledBeforeUnmount = rafSpy.mock.calls.length
    wrapper.unmount()
    resolveGum(late)
    await new Promise((r) => setTimeout(r, 20))
    const track = late.getAudioTracks()[0] as unknown as { stop: ReturnType<typeof vi.fn> }
    expect(track.stop).toHaveBeenCalled()
    // Nothing new may be scheduled once the component is gone.
    expect(rafSpy.mock.calls.length).toBe(scheduledBeforeUnmount)
    rafSpy.mockRestore()
  })

  it('shows the permission empty state before access is granted', async () => {
    installMedia({ devices: [] })
    const wrapper = mountWithPlugins(MicrophoneTest)
    await new Promise((r) => setTimeout(r, 20))
    const empty = wrapper.get('.kit-empty')
    expect(empty.text()).toContain('Allow microphone access')
    expect(empty.text()).toContain('never leaves it')
    expect(wrapper.find('[data-testid="allow-mic-button"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('reports metrics and a pass suggestion once the level moves', async () => {
    installMedia()
    const wrapper = mountWithPlugins(MicrophoneTest)
    await new Promise((r) => setTimeout(r, 20))
    await wrapper.get('[data-testid="allow-mic-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 500))

    const result = getAllResults().microphone
    const keys = (result?.metrics ?? []).map((m) => m.key)
    expect(keys).toContain('level')
    expect(keys).toContain('peak')
    expect(keys).toContain('noiseFloor')
    expect(keys).toContain('clipEvents')
    expect(keys).toContain('sampleRate')
    // 'processing' is a badges card, not a metric: one place only.
    expect(keys).not.toContain('processing')

    for (const metric of result?.metrics ?? []) {
      expect(metric.labelKey).toBe(`tests.microphone.metrics.${metric.key}`)
    }

    const level = result?.metrics?.find((m) => m.key === 'level')
    expect(level?.value === null || typeof level?.value === 'number').toBe(true)

    expect(result?.suggestion?.verdict).toBe('pass')
    expect(result?.suggestion?.reasonKey).toBe('tests.microphone.suggest.signalOk')

    const readout = wrapper.get('.level-meter__readout').text()
    expect(readout).not.toContain('Infinity')
    expect(readout).not.toContain('NaN')
    expect(readout).toMatch(/-?\d/)
    wrapper.unmount()
  })

  it('never renders -Infinity for the noise floor while it is unknown', async () => {
    installMedia()
    const wrapper = mountWithPlugins(MicrophoneTest)
    await new Promise((r) => setTimeout(r, 20))
    await wrapper.get('[data-testid="allow-mic-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 120))
    const text = wrapper.text()
    expect(text).not.toContain('Infinity')
    expect(text).not.toContain('NaN')
    const noiseMetric = getAllResults().microphone?.metrics?.find((m) => m.key === 'noiseFloor')
    expect(noiseMetric?.value === null || typeof noiseMetric?.value === 'number').toBe(true)
    wrapper.unmount()
  })

  it('offers the three visualisations', async () => {
    installMedia()
    const wrapper = mountWithPlugins(MicrophoneTest)
    await new Promise((r) => setTimeout(r, 20))
    await wrapper.get('[data-testid="allow-mic-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 200))
    const text = wrapper.text()
    expect(text).toContain('Spectrogram')
    expect(text).toContain('Spectrum')
    expect(text).toContain('Waveform')
    wrapper.unmount()
  })

  it('renders the denial callout with a retry action', async () => {
    installMedia({ error: Object.assign(new Error('denied'), { name: 'NotAllowedError' }) })
    const wrapper = mountWithPlugins(MicrophoneTest)
    await new Promise((r) => setTimeout(r, 20))
    await wrapper.get('[data-testid="allow-mic-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 120))
    const text = wrapper.text()
    expect(text).toContain('Permission denied')
    expect(wrapper.find('[data-testid="retry-mic-button"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('shows the no-device empty state when nothing is connected', async () => {
    installMedia({ devices: [], stream: fakeStream() })
    const wrapper = mountWithPlugins(MicrophoneTest)
    await new Promise((r) => setTimeout(r, 20))
    await wrapper.get('[data-testid="allow-mic-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 200))
    expect(wrapper.text()).toContain('No microphone found')
    wrapper.unmount()
  })

  it('releases tracks and cancels animation frames on unmount', async () => {
    const cancelSpy = vi.fn()
    vi.stubGlobal('cancelAnimationFrame', cancelSpy)
    const stream = fakeStream()
    installMedia({ stream })
    const wrapper = mountWithPlugins(MicrophoneTest)
    await new Promise((r) => setTimeout(r, 20))
    await wrapper.get('[data-testid="allow-mic-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 200))
    const track = stream.getAudioTracks()[0] as unknown as { stop: ReturnType<typeof vi.fn> }
    wrapper.unmount()
    await new Promise((r) => setTimeout(r, 20))
    expect(track.stop).toHaveBeenCalled()
    expect(cancelSpy).toHaveBeenCalled()
    expect(closeSpy).not.toHaveBeenCalled()
  })

  it('mounts without crashing when getUserMedia rejects immediately', async () => {
    installMedia({ error: new Error('denied'), devices: [] })
    const wrapper = mountWithPlugins(MicrophoneTest)
    await new Promise((r) => setTimeout(r, 20))
    expect(wrapper.exists()).toBe(true)
    wrapper.unmount()
  })

  it('reports no applied processing and no clip verdict before a track exists', async () => {
    installMedia({ devices: [] })
    const wrapper = mountWithPlugins(MicrophoneTest)
    await new Promise((r) => setTimeout(r, 20))

    // M1: the toggles are preferences, the card reports what was granted.
    const card = wrapper.findAll('.mic__card').find((c) => c.text().includes('Applied processing'))
    expect(card).toBeTruthy()
    expect(card!.text()).toContain('—')
    expect(card!.text()).not.toContain('EC No')
    expect(card!.text()).not.toContain('NS No')
    expect(card!.text()).not.toContain('AGC No')

    // M2: clip events are neutral, not a green zero.
    const metrics = getAllResults().microphone?.metrics ?? []
    const clips = metrics.find((m) => m.key === 'clipEvents')
    expect(clips?.value).toBeNull()
    expect(clips?.tone).toBe('neutral')

    // M3: an empty level/peak carries no unit.
    const level = metrics.find((m) => m.key === 'level')
    const peak = metrics.find((m) => m.key === 'peak')
    expect(level?.value).toBeNull()
    expect(level?.unit).toBeUndefined()
    expect(peak?.value).toBeNull()
    expect(peak?.unit).toBeUndefined()

    // M4: the reading list is guidance, not a keyboard note.
    const tips = wrapper.findAll('.mic__tips li').map((li) => li.text())
    expect(tips).toHaveLength(2)
    expect(wrapper.text()).not.toContain('Every control works with Tab')
    wrapper.unmount()
  })

  it('reports the granted processing from the track settings once it runs', async () => {
    installMedia()
    const wrapper = mountWithPlugins(MicrophoneTest)
    await new Promise((r) => setTimeout(r, 20))
    await wrapper.get('[data-testid="allow-mic-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 400))

    const card = wrapper.findAll('.mic__card').find((c) => c.text().includes('Applied processing'))
    expect(card!.text()).toContain('EC Yes')
    expect(card!.text()).toContain('NS Yes')
    expect(card!.text()).toContain('AGC No')

    const metrics = getAllResults().microphone?.metrics ?? []
    const level = metrics.find((m) => m.key === 'level')
    expect(level?.unit).toBe('dBFS')
    expect(typeof level?.value === 'number' || level?.value === null).toBe(true)
    wrapper.unmount()
  })

  // M2-audio (phone): the permission copy names the tap, the record→play-back
  // flow is the touch column, and the visualisation picker is absent. The
  // desktop cases above prove the same component without the profile.
  it('phone profile: gesture-first permission copy, touch recorder, no view picker', async () => {
    useDeviceProfile().setProfile('phone')
    installMedia()
    const wrapper = mountWithPlugins(MicrophoneTest)
    await new Promise((r) => setTimeout(r, 20))

    const empty = wrapper.get('.kit-empty')
    // The prompt comes from the button tap (iOS gesture requirement), and the
    // phone copy says so instead of the desktop sentence.
    expect(empty.text()).toContain('will ask for microphone access when you tap')
    // The touch recorder is in the controls slot already; its hint is the
    // record step the phone flow leads with once access is granted.
    expect(wrapper.find('.recorder__touch-hint').exists()).toBe(true)

    await wrapper.get('[data-testid="allow-mic-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 300))

    expect(wrapper.find('.mic__controls--touch').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="record-button"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="record-button"]').classes()).toContain('kit-button--lg')
    expect(wrapper.get('.recorder__touch-hint').text()).toContain('Tap Record')
    // The picker is hidden on a phone, so there is nothing to switch to.
    expect(wrapper.find('.mic__scope .kit-segmented').exists()).toBe(false)
    wrapper.unmount()
  })

  it('phone profile: Spanish copy for the new strings', async () => {
    useDeviceProfile().setProfile('phone')
    i18n.global.locale.value = 'es'
    installMedia()
    const wrapper = mountWithPlugins(MicrophoneTest)
    await new Promise((r) => setTimeout(r, 20))
    expect(wrapper.get('.kit-empty').text()).toContain('cuando toques el botón')
    await wrapper.get('[data-testid="allow-mic-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 300))
    expect(wrapper.get('.recorder__touch-hint').text()).toContain('Toca Grabar')
    wrapper.unmount()
  })

  it('desktop profile is unchanged: no touch wrapper, picker present', async () => {
    installMedia()
    const wrapper = mountWithPlugins(MicrophoneTest)
    await new Promise((r) => setTimeout(r, 20))
    await wrapper.get('[data-testid="allow-mic-button"]').trigger('click')
    await new Promise((r) => setTimeout(r, 300))
    expect(wrapper.find('.mic__controls--touch').exists()).toBe(false)
    expect(wrapper.find('[data-testid="record-button"]').classes()).toContain('kit-button--sm')
    expect(wrapper.text()).not.toContain('Tap Record, speak')
    wrapper.unmount()
  })
})
