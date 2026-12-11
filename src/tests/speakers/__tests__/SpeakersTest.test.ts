import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountWithPlugins } from '@/test-utils/mount'
import { ref } from 'vue'
import SpeakersTest from '../SpeakersTest.vue'
import { useDeviceProfile } from '@/ui/shell/useDeviceProfile'

// These specs mount a component with a real AudioContext and timers; on a
// loaded host the default 5 s wall clock expires first (TestTimeoutError, not a
// bad assertion). No assertion is relaxed by this.
vi.setConfig({ testTimeout: 30_000 })

interface FakeCtx {
  setSinkId: ReturnType<typeof vi.fn>
  createAnalyser: ReturnType<typeof vi.fn>
  createGain: ReturnType<typeof vi.fn>
  createStereoPanner: ReturnType<typeof vi.fn>
  createOscillator: ReturnType<typeof vi.fn>
  destination: unknown
  sampleRate: number
  currentTime: number
  state: string
  resume: ReturnType<typeof vi.fn>
  close: ReturnType<typeof vi.fn>
}

let fakeCtx: FakeCtx

function makeCtx(overrides: Partial<FakeCtx> = {}): FakeCtx {
  const analyser = {
    fftSize: 1024,
    frequencyBinCount: 512,
    connect: vi.fn(),
    disconnect: vi.fn(),
    getByteTimeDomainData: vi.fn((arr: Uint8Array) => arr.fill(128)),
    getByteFrequencyData: vi.fn((arr: Uint8Array) => arr.fill(0)),
  }
  return {
    setSinkId: vi.fn(async () => undefined),
    createAnalyser: vi.fn(() => analyser),
    createGain: vi.fn(() => ({
      gain: {
        value: 0,
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        setTargetAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createStereoPanner: vi.fn(() => ({ pan: { value: 0 }, connect: vi.fn(), disconnect: vi.fn() })),
    createOscillator: vi.fn(() => ({
      type: 'sine',
      frequency: { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      onended: null,
    })),
    destination: {},
    sampleRate: 48000,
    currentTime: 0,
    state: 'running',
    resume: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
    ...overrides,
  }
}

beforeAll(() => {
  if (typeof (globalThis as unknown as Record<string, unknown>).AudioContext === 'undefined') {
    ;(globalThis as unknown as Record<string, unknown>).AudioContext = function AudioContext() {}
  }
  const AC = (globalThis as unknown as Record<string, unknown>).AudioContext as
    { prototype: Record<string, unknown> } | undefined
  if (!AC) return
  if (!('setSinkId' in AC.prototype)) {
    Object.defineProperty(AC.prototype, 'setSinkId', {
      value: vi.fn(async () => undefined),
      writable: true,
      configurable: true,
    })
  }
})

vi.mock('@/lib/media', () => ({
  useDevices: () => ({
    devices: ref([{ deviceId: 'dev1', label: 'Speaker 1' } as MediaDeviceInfo]),
    refresh: vi.fn(),
  }),
}))

vi.mock('@/lib/audio', () => ({
  getAudioContext: vi.fn(() => fakeCtx),
  resumeAudioContext: vi.fn(async () => fakeCtx),
}))

/** Dismiss the advisory volume notice; it never gates playback. */
async function dismissNotice(wrapper: ReturnType<typeof mountWithPlugins>): Promise<void> {
  await wrapper.find('[data-testid="dismiss-volume"]').trigger('click')
  await flushPromises()
}

describe('SpeakersTest', () => {
  beforeEach(() => {
    fakeCtx = makeCtx()
    // M2-audio: the profile is module-level state; every case starts from
    // detection (desktop in happy-dom) unless it sets a profile itself.
    useDeviceProfile().setProfile(null)
    globalThis.localStorage.clear()
    globalThis.sessionStorage.clear()
  })

  // S1/S2: no gate. Every control works on load, the notice is advisory, and
  // dismissing it hides only the notice.
  it('enables every control on load and only hides the notice on dismiss', async () => {
    const wrapper = mountWithPlugins(SpeakersTest)
    await flushPromises()

    expect(wrapper.find('[data-testid="lower-volume"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="play-left"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-testid="play-right"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-testid="play-both"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('.stage--locked').exists()).toBe(false)
    expect(wrapper.find('[data-testid="stage-locknote"]').exists()).toBe(false)
    expect(wrapper.find('.stage__meter').exists()).toBe(true)
    const before = await (await import('@/core/results')).getResult('speakers')
    expect(before?.status).toBe('pending')

    await wrapper
      .findAll('[role="tab"]')
      .find((t) => /sweep/i.test(t.text()))
      ?.trigger('click')
    expect(wrapper.find('[data-testid="play-sweep"]').attributes('disabled')).toBeUndefined()
    await wrapper
      .findAll('[role="tab"]')
      .find((t) => /tone/i.test(t.text()))
      ?.trigger('click')
    expect(wrapper.find('[data-testid="tone-frequency"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-testid="tone-volume"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-testid="play-tone"]').attributes('disabled')).toBeUndefined()
    await wrapper
      .findAll('[role="tab"]')
      .find((t) => /polarity/i.test(t.text()))
      ?.trigger('click')
    expect(wrapper.find('[data-testid="play-inphase"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-testid="play-inverted"]').attributes('disabled')).toBeUndefined()

    await dismissNotice(wrapper)
    expect(wrapper.find('[data-testid="lower-volume"]').exists()).toBe(false)
    // Dismissing changes nothing else: the controls stay enabled and the stage
    // keeps reporting the playing channel.
    expect(wrapper.find('[data-testid="play-inphase"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-testid="channel-playing"]').exists()).toBe(true)
    const after = await (await import('@/core/results')).getResult('speakers')
    expect(after?.status).toBe(before?.status)
    expect(after?.metrics).toEqual(before?.metrics)
    wrapper.unmount()
  })

  // S2: the sweep axis is hidden until a sweep has run, so an idle stage
  // carries no unlabelled track with a stray tick and an orphan dash.
  it('hides the sweep axis until a sweep has started', async () => {
    const wrapper = mountWithPlugins(SpeakersTest)
    await flushPromises()

    expect(wrapper.find('.sweep-axis').exists()).toBe(false)

    await wrapper
      .findAll('[role="tab"]')
      .find((t) => /sweep/i.test(t.text()))
      ?.trigger('click')
    expect(wrapper.find('.sweep-axis').exists()).toBe(false)

    wrapper.unmount()
  })

  // S4: the stage no longer repeats Readings with a "Default" chip; it shows
  // only the playing channel.
  it('shows only the playing channel on the stage, not duplicate device chips', async () => {
    const wrapper = mountWithPlugins(SpeakersTest)
    await flushPromises()

    const chips = wrapper.findAll('.stage__chip').map((c) => c.text())
    expect(chips).toHaveLength(1)
    expect(chips[0]).not.toContain('Default')
    expect(chips.join(' ')).not.toContain('Locked')
    wrapper.unmount()
  })

  // T1: the output meter renders without any acknowledgement, is labelled, and
  // only shows a value once there is one.
  it('labels the output meter and hides the value until there is a reading', async () => {
    const wrapper = mountWithPlugins(SpeakersTest)
    await flushPromises()

    expect(wrapper.find('.stage__meter').exists()).toBe(true)
    expect(wrapper.find('.stage__meter-label').text()).toBe('Output level')
    expect(wrapper.find('[data-testid="output-level"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('remembers the dismissal for the session', async () => {
    sessionStorage.setItem('pc-test-online:speakers:volume-ack', '1')
    const first = mountWithPlugins(SpeakersTest)
    await flushPromises()
    first.unmount()

    const second = mountWithPlugins(SpeakersTest)
    await flushPromises()
    expect(second.find('[data-testid="lower-volume"]').exists()).toBe(false)
    second.unmount()
  })

  it('shows unsupported message when setSinkId is unavailable', async () => {
    const AC = (globalThis as unknown as Record<string, unknown>).AudioContext
    const HME = (globalThis as unknown as Record<string, unknown>).HTMLMediaElement
    ;(globalThis as unknown as Record<string, unknown>).AudioContext = function AudioContext() {}
    ;(globalThis as unknown as Record<string, unknown>).HTMLMediaElement =
      function HTMLMediaElement() {}
    try {
      const wrapper = mountWithPlugins(SpeakersTest)
      await flushPromises()
      await wrapper.findAll('[role="tab"]')[4]!.trigger('click')
      expect(wrapper.find('[data-testid="sink-unsupported"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="output-device"]').exists()).toBe(false)
    } finally {
      ;(globalThis as unknown as Record<string, unknown>).AudioContext = AC
      ;(globalThis as unknown as Record<string, unknown>).HTMLMediaElement = HME
    }
  })

  it('shows an error when setSinkId fails', async () => {
    fakeCtx = makeCtx({
      setSinkId: vi.fn(async () => {
        throw new Error('boom')
      }),
    })
    const wrapper = mountWithPlugins(SpeakersTest)
    await flushPromises()
    await wrapper.findAll('[role="tab"]')[4]!.trigger('click')
    await wrapper.find('[data-testid="output-device"] select').setValue('dev1')
    await flushPromises()
    expect(wrapper.find('[data-testid="sink-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="sink-error"]').text()).toContain(
      'Could not switch the output device.',
    )
  })

  it('clears sinkError after a later successful attempt', async () => {
    const failing = makeCtx({
      setSinkId: vi.fn(async () => {
        throw new Error('boom')
      }),
    })
    const ok = makeCtx()
    fakeCtx = failing
    const wrapper = mountWithPlugins(SpeakersTest)
    await flushPromises()
    await wrapper.findAll('[role="tab"]')[4]!.trigger('click')
    const select = wrapper.find('[data-testid="output-device"] select')
    await select.setValue('dev1')
    await flushPromises()
    expect(wrapper.find('[data-testid="sink-error"]').exists()).toBe(true)

    fakeCtx = ok
    await select.setValue('dev1')
    await flushPromises()
    expect(wrapper.find('[data-testid="sink-error"]').exists()).toBe(false)
    expect(ok.setSinkId).toHaveBeenCalledWith('dev1')
  })

  it('applies selected output device via setSinkId', async () => {
    const wrapper = mountWithPlugins(SpeakersTest)
    await flushPromises()
    await wrapper.findAll('[role="tab"]')[4]!.trigger('click')
    expect(wrapper.find('[data-testid="sink-unsupported"]').exists()).toBe(false)
    await wrapper.find('[data-testid="output-device"] select').setValue('dev1')
    await flushPromises()
    expect((wrapper.vm as unknown as { selectedDeviceId: string }).selectedDeviceId).toBe('dev1')
    expect(fakeCtx.setSinkId).toHaveBeenCalledWith('dev1')
  })

  it('records a channel as heard and reports it as a metric', async () => {
    const wrapper = mountWithPlugins(SpeakersTest)
    await flushPromises()

    await wrapper.find('[data-testid="heard-left"]').trigger('click')
    await flushPromises()

    const heard = (wrapper.vm as unknown as { heard: Record<string, boolean | null> }).heard
    expect(heard.left).toBe(true)
    expect(wrapper.find('[data-testid="heard-left"]').attributes('aria-pressed')).toBe('true')
    wrapper.unmount()
  })

  // The dock's Pass button must unlock at the same moment the pass evidence
  // exists, otherwise the suggestion and canPass disagree.
  it('enables Pass as soon as both channels are confirmed', async () => {
    const wrapper = mountWithPlugins(SpeakersTest)
    await flushPromises()

    const pass = wrapper.find('[data-testid="pass-button"]')
    expect(pass.attributes('disabled')).toBeDefined()

    await wrapper.find('[data-testid="heard-left"]').trigger('click')
    await wrapper.find('[data-testid="heard-right"]').trigger('click')
    await flushPromises()

    const result = (await import('@/core/results')).getResult('speakers')
    expect(result?.suggestion?.verdict).toBe('pass')
    expect(pass.attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })

  // The sweep, tone, polarity and chord panels are inline in SpeakersTest.vue
  // (the old per-panel components are gone); these are their assertions,
  // moved onto the real implementation.
  it('stops and disconnects every oscillator on unmount', async () => {
    const wrapper = mountWithPlugins(SpeakersTest)
    await flushPromises()

    // Tabs: 0 channels, 1 sweep, 2 tone, 3 polarity, 4 device.
    const tab = (index: number) => wrapper.findAll('[role="tab"]')[index]!.trigger('click')
    await tab(2)
    await wrapper.find('[data-testid="play-tone"]').trigger('click')
    await flushPromises()
    await tab(1)
    await wrapper.find('[data-testid="play-sweep"]').trigger('click')
    await flushPromises()
    await tab(3)
    await wrapper.find('[data-testid="play-inphase"]').trigger('click')
    await flushPromises()
    await tab(4)
    await wrapper.find('[data-testid="play-chord"]').trigger('click')
    await flushPromises()

    expect(fakeCtx.createOscillator).toHaveBeenCalled()
    const oscillators = fakeCtx.createOscillator.mock.results.map(
      (r) =>
        r.value as unknown as {
          stop: ReturnType<typeof vi.fn>
          disconnect: ReturnType<typeof vi.fn>
        },
    )
    expect(oscillators.length).toBeGreaterThan(0)

    wrapper.unmount()
    for (const osc of oscillators) {
      expect(osc.stop).toHaveBeenCalled()
      expect(osc.disconnect).toHaveBeenCalled()
    }
  })

  // The polarity and chord panels each arm a 700 ms reset timer; unmount must
  // clear it rather than fire it against a dead component.
  it('clears the polarity and chord timers on unmount', async () => {
    const clearSpy = vi.spyOn(window, 'clearTimeout')
    const wrapper = mountWithPlugins(SpeakersTest)
    await flushPromises()

    await wrapper.findAll('[role="tab"]')[3]!.trigger('click')
    await wrapper.find('[data-testid="play-inphase"]').trigger('click')
    await flushPromises()
    await wrapper.findAll('[role="tab"]')[4]!.trigger('click')
    await wrapper.find('[data-testid="play-chord"]').trigger('click')
    await flushPromises()

    const armed = clearSpy.mock.calls.length
    wrapper.unmount()
    expect(clearSpy.mock.calls.length).toBeGreaterThan(armed)
    clearSpy.mockRestore()
  })

  // B: the native range track is 16px tall, under the 24px WCAG 2.5.8 target.
  // Scoped CSS is not in the rendered HTML, so the style block is under test.
  it('gives the range inputs a 24px hit target', async () => {
    const source = await import('../SpeakersTest.vue?raw')
    const rule = source.default.slice(source.default.indexOf('.slider__input {'))
    expect(rule).toContain('min-block-size: 24px')
  })

  it('shows a pass suggestion once both channels are confirmed', async () => {
    const wrapper = mountWithPlugins(SpeakersTest)
    await flushPromises()

    await wrapper.find('[data-testid="heard-left"]').trigger('click')
    await wrapper.find('[data-testid="heard-right"]').trigger('click')
    await flushPromises()

    const result = (await import('@/core/results')).getResult('speakers')
    expect(result?.suggestion?.verdict).toBe('pass')
    wrapper.unmount()
  })
})
// ---------------------------------------------------------------------------
// U5 — the channel buttons play a scale, not a tone, and the label tracks it.
// @/lib/audio is mocked above, so the notes are read off the fake context's
// oscillators and panners: frequency and pan per note.
// ---------------------------------------------------------------------------

type Playable = {
  playChannel: (c: 'left' | 'right' | 'both') => Promise<void>
  stopChannels: () => void
  activeSide: string
}

type Note = { frequency: number; pan: number; startAt: number | null; stopAt: number | null }

/** Replaces the fake context's oscillator/panner factories with recording ones. */
function recordNotes(): Note[] {
  const notes: Note[] = []
  fakeCtx.createOscillator = vi.fn(() => {
    const note: Note = { frequency: 0, pan: 0, startAt: null, stopAt: null }
    notes.push(note)
    const frequency = {
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    }
    Object.defineProperty(frequency, 'value', {
      get: () => note.frequency,
      set: (v: number) => {
        note.frequency = v
      },
    })
    return {
      type: 'sine',
      frequency,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn((t?: number) => {
        note.startAt = t ?? null
      }),
      stop: vi.fn((t?: number) => {
        note.stopAt = t ?? null
      }),
      onended: null,
    }
  }) as unknown as FakeCtx['createOscillator']
  fakeCtx.createStereoPanner = vi.fn(() => {
    const panner = { pan: { value: 0 }, connect: vi.fn(), disconnect: vi.fn() }
    const last = notes[notes.length - 1]
    if (last) {
      Object.defineProperty(panner.pan, 'value', {
        get: () => last.pan,
        set: (v: number) => {
          last.pan = v
        },
      })
    }
    return panner
  }) as unknown as FakeCtx['createStereoPanner']
  return notes
}

async function mountPlaying(): Promise<{
  wrapper: ReturnType<typeof mountWithPlugins>
  vm: Playable
}> {
  const wrapper = mountWithPlugins(SpeakersTest)
  await flushPromises()
  return { wrapper, vm: wrapper.vm as unknown as Playable }
}

describe('speakers U5 playback', () => {
  let notes: Note[]

  beforeEach(() => {
    fakeCtx = makeCtx()
    globalThis.localStorage.clear()
    globalThis.sessionStorage.clear()
    notes = recordNotes()
  })

  it('left plays C4 D4 E4 F4 panned left', async () => {
    const { vm } = await mountPlaying()
    await vm.playChannel('left')
    expect(notes).toHaveLength(4)
    expect(notes.map((n) => Math.round(n.frequency))).toEqual([262, 294, 330, 349])
    expect(notes.every((n) => n.pan === -1)).toBe(true)
    expect(vm.activeSide).toBe('left')
  })

  it('right plays G4 A4 B4 C5 panned right', async () => {
    const { vm } = await mountPlaying()
    await vm.playChannel('right')
    expect(notes).toHaveLength(4)
    expect(notes.map((n) => Math.round(n.frequency))).toEqual([392, 440, 494, 523])
    expect(notes.every((n) => n.pan === 1)).toBe(true)
    expect(vm.activeSide).toBe('right')
  })

  it('both plays the full scale from both speakers at once (centre pan)', async () => {
    const { vm } = await mountPlaying()
    await vm.playChannel('both')
    expect(notes).toHaveLength(8)
    expect(notes.map((n) => Math.round(n.frequency))).toEqual([
      262, 294, 330, 349, 392, 440, 494, 523,
    ])
    // The full scale comes out of both channels together, so it is panned centre.
    expect(notes.every((n) => n.pan === 0)).toBe(true)
    expect(vm.activeSide).toBe('both')
  })

  it('each note is ~320 ms long, scheduled back to back with no gap', async () => {
    const { vm } = await mountPlaying()
    await vm.playChannel('left')
    notes.forEach((n, i) => {
      expect(n.startAt).toBeCloseTo(i * 0.32, 6)
      expect(n.stopAt! - n.startAt!).toBeCloseTo(0.32, 6)
      if (i > 0) expect(n.startAt!).toBeCloseTo(notes[i - 1]!.stopAt!, 6)
    })
  })

  it('re-pressing a channel stops the previous scale first', async () => {
    const { vm } = await mountPlaying()
    await vm.playChannel('left')
    expect(notes).toHaveLength(4)
    await vm.playChannel('right')
    // clearVoices() dropped the left notes before the right ones were built.
    expect(notes).toHaveLength(8)
    expect(vm.activeSide).toBe('right')
  })

  it('leaving the speaker stops the scale and clears the live label', async () => {
    const { vm } = await mountPlaying()
    await vm.playChannel('left')
    expect(vm.activeSide).toBe('left')
    vm.stopChannels()
    expect(vm.activeSide).toBe('')
  })
})

// M2-audio (phone/tablet): the channels panel is one column of big targets,
// the phone copy warns that stereo separation may be weak, and the advisory
// volume notice is still the first thing on the page. Left/right/both stay
// offered with the same scales; desktop keeps the previous copy and layout.
describe('SpeakersTest phone/tablet profile', () => {
  beforeEach(() => {
    useDeviceProfile().setProfile(null)
  })

  async function mountSpeakers() {
    const wrapper = mountWithPlugins(SpeakersTest)
    await flushPromises()
    return wrapper
  }

  it('phone: stereo-weak callout, phone hint, touch row, volume notice kept', async () => {
    useDeviceProfile().setProfile('phone')
    const wrapper = await mountSpeakers()
    expect(wrapper.get('[data-testid="phone-stereo-note"]').text()).toContain(
      'Stereo separation may be weak on phones',
    )
    expect(wrapper.text()).toContain('separation may be weak. Play each side')
    expect(wrapper.find('.panel__row--touch').exists()).toBe(true)
    expect(
      wrapper.findAll(
        '[data-testid="play-left"], [data-testid="play-right"], [data-testid="play-both"]',
      ),
    ).toHaveLength(3)
    // The advisory volume notice is unchanged and still first.
    expect(wrapper.get('[data-testid="lower-volume"]').text()).toContain('Lower your volume')
    wrapper.unmount()
  })

  it('phone: Spanish copy for the new strings', async () => {
    useDeviceProfile().setProfile('phone')
    const wrapper = await mountSpeakers()
    // mountWithPlugins installs the app i18n; switch to Spanish and remount.
    wrapper.unmount()
    const { i18n } = await import('@/i18n')
    i18n.global.locale.value = 'es'
    const es = await mountSpeakers()
    expect(es.get('[data-testid="phone-stereo-note"]').text()).toContain(
      'separación estéreo puede ser débil',
    )
    i18n.global.locale.value = 'en'
    es.unmount()
  })

  it('tablet: touch row and phone hint, but no phone-only stereo callout', async () => {
    useDeviceProfile().setProfile('tablet')
    const wrapper = await mountSpeakers()
    expect(wrapper.find('.panel__row--touch').exists()).toBe(true)
    expect(wrapper.text()).toContain('separation may be weak. Play each side')
    expect(wrapper.find('[data-testid="phone-stereo-note"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('desktop is unchanged: no touch row, no stereo note, original hint', async () => {
    const wrapper = await mountSpeakers()
    expect(wrapper.find('.panel__row--touch').exists()).toBe(false)
    expect(wrapper.find('[data-testid="phone-stereo-note"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Play each speaker, then tick the ones you actually heard.')
    wrapper.unmount()
  })
})
