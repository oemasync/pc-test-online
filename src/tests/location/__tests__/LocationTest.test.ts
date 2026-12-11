import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import { getResult, reset } from '@/core/results'
import { i18n } from '@/i18n'

const mountTest = async () => {
  const LocationTest = (await import('../LocationTest.vue')).default
  return mountWithPlugins(LocationTest)
}

interface GeoCall {
  opts: PositionOptions
  onOk: (p: GeolocationPosition) => void
  onErr: (e: GeolocationPositionError) => void
}

function installGeo(): { calls: GeoCall[]; clearWatch: ReturnType<typeof vi.fn> } {
  const calls: GeoCall[] = []
  const clearWatch = vi.fn()
  const watchPosition = vi.fn(
    (onOk: GeoCall['onOk'], onErr: GeoCall['onErr'], opts: PositionOptions) => {
      calls.push({ opts, onOk, onErr })
      return calls.length
    },
  )
  Object.defineProperty(navigator, 'geolocation', {
    value: { watchPosition, clearWatch },
    configurable: true,
    writable: true,
  })
  return { calls, clearWatch }
}

function call(geo: { calls: GeoCall[] }, i = 0): GeoCall {
  const c = geo.calls[i]
  if (!c) throw new Error(`no geolocation call at index ${i}`)
  return c
}

function position(
  accuracy: number,
  over: Partial<GeolocationCoordinates> = {},
): GeolocationPosition {
  return {
    coords: {
      latitude: 51.5074123,
      longitude: -0.1278123,
      accuracy,
      altitude: 12,
      altitudeAccuracy: 1,
      heading: 90,
      speed: 1.2,
      ...over,
    },
    timestamp: 1_000,
  } as GeolocationPosition
}

describe('LocationTest', () => {
  beforeEach(() => {
    reset()
  })

  afterEach(() => {
    delete (navigator as { geolocation?: unknown }).geolocation
    vi.restoreAllMocks()
  })

  it('shows the unsupported card without the API', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      value: undefined,
      configurable: true,
      writable: true,
    })
    const wrapper = await mountTest()
    expect(wrapper.find('[data-testid="location-unsupported"]').exists()).toBe(true)
  })

  it('asks nothing on load and requests from a tap with high accuracy on', async () => {
    const geo = installGeo()
    const wrapper = await mountTest()
    expect(geo.calls).toHaveLength(0)
    expect(wrapper.find('[data-testid="location-hint"]').exists()).toBe(true)

    await wrapper.get('[data-testid="location-allow"]').trigger('click')
    expect(geo.calls).toHaveLength(1)
    expect(call(geo, 0).opts.enableHighAccuracy).toBe(true)
    expect(wrapper.find('[data-testid="location-searching"]').exists()).toBe(true)
  })

  it('passes on a fix at 100 m or better and shows the readout', async () => {
    const geo = installGeo()
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="location-allow"]').trigger('click')

    call(geo, 0).onOk(position(9))
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="location-done"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="location-coordinates"]').text()).toContain('51.507, -0.128')
    expect(wrapper.get('[data-testid="location-accuracy-circle"]').attributes('style')).toContain(
      'width',
    )
    expect(wrapper.get('[data-testid="pass-button"]').attributes('disabled')).toBeUndefined()
    // The watch stays live for the 20 s live view; it is cleared by the unmount.
    expect(geo.clearWatch).not.toHaveBeenCalled()
  })

  it('keeps looking on a poor fix and shows speed and heading when moving', async () => {
    const geo = installGeo()
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="location-allow"]').trigger('click')

    call(geo, 0).onOk(position(4_200))
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="pass-button"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="location-motion"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="location-readout"]').text()).toContain('m')

    call(geo, 0).onOk(position(6))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="location-done"]').exists()).toBe(true)
  })

  it('shows the denied state with guidance and offers a retry', async () => {
    const geo = installGeo()
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="location-allow"]').trigger('click')

    call(geo, 0).onErr({
      code: 1,
      message: 'denied',
      PERMISSION_DENIED: 1,
      POSITION_UNAVAILABLE: 2,
      TIMEOUT: 3,
    })
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="location-denied"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="location-denied"]').text()).toContain('settings')

    await wrapper.get('[data-testid="location-allow"]').trigger('click')
    expect(geo.calls).toHaveLength(2)
  })

  it('shows the unavailable state on any other error code', async () => {
    const geo = installGeo()
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="location-allow"]').trigger('click')
    call(geo, 0).onErr({
      code: 2,
      message: 'no fix',
      PERMISSION_DENIED: 1,
      POSITION_UNAVAILABLE: 2,
      TIMEOUT: 3,
    })
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="location-unavailable"]').exists()).toBe(true)
  })

  it('maps the browser timeout (code 3) to the timeout state', async () => {
    const geo = installGeo()
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="location-allow"]').trigger('click')
    call(geo, 0).onErr({
      code: 3,
      message: 'timed out',
      PERMISSION_DENIED: 1,
      POSITION_UNAVAILABLE: 2,
      TIMEOUT: 3,
    })
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="location-timeout"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="location-unavailable"]').exists()).toBe(false)
    expect(geo.clearWatch).toHaveBeenCalled()
  })

  it('times out on the 60 s ticker when the browser never calls back', async () => {
    vi.useFakeTimers()
    try {
      const geo = installGeo()
      const wrapper = await mountTest()
      await wrapper.get('[data-testid="location-allow"]').trigger('click')
      expect(wrapper.find('[data-testid="location-searching"]').exists()).toBe(true)

      // Nothing arrives; the local deadline has to fire on its own.
      await vi.advanceTimersByTimeAsync(60_500)
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-testid="location-timeout"]').exists()).toBe(true)
      expect(geo.clearWatch).toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows the progress bar and the elapsed-of-60s line while locating', async () => {
    vi.useFakeTimers()
    try {
      const geo = installGeo()
      const wrapper = await mountTest()
      await wrapper.get('[data-testid="location-allow"]').trigger('click')
      await vi.advanceTimersByTimeAsync(30_000)
      await wrapper.vm.$nextTick()

      const bar = wrapper.get('[data-testid="location-progress"]')
      expect(bar.attributes('aria-valuenow')).toBe('50')
      expect(wrapper.get('[data-testid="location-searching-time"]').text()).toContain('30s')
      expect(wrapper.get('[data-testid="location-searching-time"]').text()).toContain('60s')
      // The poor fix never arrived, so the dial is still waiting.
      expect(call(geo, 0).opts.enableHighAccuracy).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps watching for 20 s after the first good fix, then clears', async () => {
    vi.useFakeTimers()
    try {
      const geo = installGeo()
      const wrapper = await mountTest()
      await wrapper.get('[data-testid="location-allow"]').trigger('click')
      call(geo, 0).onOk(position(9))
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-testid="location-done"]').exists()).toBe(true)
      expect(geo.clearWatch).not.toHaveBeenCalled()

      // A better fix lands during the live view and updates the readout.
      call(geo, 0).onOk(position(4))
      await wrapper.vm.$nextTick()
      expect(wrapper.get('[data-testid="location-readout"]').text()).toContain('4 m')

      await vi.advanceTimersByTimeAsync(20_500)
      expect(geo.clearWatch).toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not show a NaN heading when the phone is still', async () => {
    const geo = installGeo()
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="location-allow"]').trigger('click')
    // A still phone: heading null, speed 0.
    call(geo, 0).onOk({
      coords: {
        latitude: 51.5074123,
        longitude: -0.1278123,
        accuracy: 9,
        altitude: null,
        altitudeAccuracy: null,
        speed: 0,
        heading: null,
      },
      timestamp: 1_000,
    } as GeolocationPosition)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="location-motion"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('NaN')
  })

  it('clears the watch on unmount', async () => {
    const geo = installGeo()
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="location-allow"]').trigger('click')
    expect(geo.clearWatch).not.toHaveBeenCalled()
    wrapper.unmount()
    expect(geo.clearWatch).toHaveBeenCalled()
  })

  it('never writes coordinates into the stored result', async () => {
    const geo = installGeo()
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="location-allow"]').trigger('click')
    call(geo, 0).onOk(position(7))
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="pass-button"]').trigger('click')

    const stored = getResult('location')
    expect(stored?.details).toEqual({
      supported: true,
      accuracyMetres: 7,
      // Elapsed from the tap to the first fix, so it is a small number of ms.
      firstFixMs: expect.any(Number),
      highAccuracy: true,
    })
    expect(JSON.stringify(stored)).not.toMatch(/51\.5|-0\.12|latitude|longitude/i)
  })

  it('formats the first-fix readout in the active locale', async () => {
    vi.useFakeTimers()
    try {
      const geo = installGeo()
      const wrapper = await mountTest()
      await wrapper.get('[data-testid="location-allow"]').trigger('click')
      // The fix lands 1.234 s after the tap, so the readout carries a decimal:
      // "1.2 s" in English, "1,2 s" in Spanish.
      await vi.advanceTimersByTimeAsync(1_234)
      call(geo, 0).onOk(position(9))
      await wrapper.vm.$nextTick()
      expect(wrapper.get('[data-testid="location-readout"]').text()).toContain('1.2 s')

      // Switching language re-formats the readout; an English decimal point in
      // a Spanish UI would mean the formatter never received the locale.
      i18n.global.locale.value = 'es'
      try {
        await wrapper.vm.$nextTick()
        expect(wrapper.get('[data-testid="location-readout"]').text()).toContain('1,2 s')
      } finally {
        i18n.global.locale.value = 'en'
      }
    } finally {
      vi.useRealTimers()
    }
  })
})
