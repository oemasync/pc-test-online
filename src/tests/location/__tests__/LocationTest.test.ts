import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import { getResult, reset } from '@/core/results'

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
    expect(geo.clearWatch).toHaveBeenCalled()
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
})
