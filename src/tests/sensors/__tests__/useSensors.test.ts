import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, h } from 'vue'
import { mountWithPlugins } from '@/test-utils/mount'
import { useSensors } from '../useSensors'

describe('useSensors requestPermission', () => {
  let api: ReturnType<typeof useSensors>

  beforeEach(() => {
    const Comp = defineComponent({
      setup() {
        api = useSensors()
        return () => h('div')
      },
    })
    mountWithPlugins(Comp)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('granted path', async () => {
    const reqDO = vi.fn().mockResolvedValue('granted')
    const reqDM = vi.fn().mockResolvedValue('granted')
    vi.stubGlobal('DeviceOrientationEvent', { requestPermission: reqDO })
    vi.stubGlobal('DeviceMotionEvent', { requestPermission: reqDM })

    await api.requestPermission()

    expect(api.permissionStatus.value).toBe('granted')
    expect(api.needsPermission.value).toBe(false)
    expect(api.permissionError.value).toBeNull()
  })

  it('denied path', async () => {
    const reqDO = vi.fn().mockResolvedValue('denied')
    vi.stubGlobal('DeviceOrientationEvent', { requestPermission: reqDO })
    vi.stubGlobal('DeviceMotionEvent', { requestPermission: vi.fn().mockResolvedValue('granted') })

    await api.requestPermission()

    expect(api.permissionStatus.value).toBe('denied')
    expect(api.needsPermission.value).toBe(true)
    expect(api.permissionError.value).toBeNull()
  })

  it('throw path records error name', async () => {
    const err = new Error('boom')
    err.name = 'NotAllowedError'
    const reqDO = vi.fn().mockRejectedValue(err)
    vi.stubGlobal('DeviceOrientationEvent', { requestPermission: reqDO })
    vi.stubGlobal('DeviceMotionEvent', { requestPermission: vi.fn().mockResolvedValue('granted') })

    await api.requestPermission()

    expect(api.permissionStatus.value).toBe('denied')
    expect(api.needsPermission.value).toBe(true)
    expect(api.permissionError.value).toBe('NotAllowedError')
  })

  it('vibrate records a yes result when the API returns true', () => {
    const vibrate = vi.fn().mockReturnValue(true)
    Object.defineProperty(navigator, 'vibrate', {
      value: vibrate,
      configurable: true,
      writable: true,
    })
    api.vibrate()
    expect(vibrate).toHaveBeenCalledWith(200)
    expect(api.vibrationResult.value).toBe('yes')
    delete (navigator as { vibrate?: unknown }).vibrate
  })

  it('records a no result when vibrate returns false', () => {
    Object.defineProperty(navigator, 'vibrate', {
      value: () => false,
      configurable: true,
      writable: true,
    })
    api.vibrate()
    expect(api.vibrationResult.value).toBe('no')
    delete (navigator as { vibrate?: unknown }).vibrate
  })

  it('records unsupported when vibrate is missing', () => {
    delete (navigator as { vibrate?: unknown }).vibrate
    const mod = api
    mod.vibrate()
    expect(mod.vibrationResult.value).toBe('unsupported')
  })

  it('exposes a unified history object with accel/gyro/gravity arrays', () => {
    expect(Array.isArray(api.history.value.accel)).toBe(true)
    expect(Array.isArray(api.history.value.gyro)).toBe(true)
    expect(Array.isArray(api.history.value.gravity)).toBe(true)
  })
})
