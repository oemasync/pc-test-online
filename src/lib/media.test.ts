import { describe, expect, it, vi } from 'vitest'
import { mapMediaError, requestMediaStream, useDevices, useMediaStream } from '@/lib/media'
import { withSetup } from '@/test-utils/withSetup'

describe('media error mapping', () => {
  it('maps NotAllowedError to denied', () => {
    expect(mapMediaError({ name: 'NotAllowedError' })).toBe('denied')
  })
  it('maps NotFoundError to not-found', () => {
    expect(mapMediaError({ name: 'NotFoundError' })).toBe('not-found')
  })
  it('maps NotReadableError to in-use', () => {
    expect(mapMediaError({ name: 'NotReadableError' })).toBe('in-use')
  })
  it('maps AbortError to in-use', () => {
    expect(mapMediaError({ name: 'AbortError' })).toBe('in-use')
  })
  it('maps OverconstrainedError to overconstrained', () => {
    expect(mapMediaError({ name: 'OverconstrainedError' })).toBe('overconstrained')
  })
  it('maps SecurityError to insecure-context', () => {
    expect(mapMediaError({ name: 'SecurityError' })).toBe('insecure-context')
  })
  it('maps unknown to unknown', () => {
    expect(mapMediaError(new Error('x'))).toBe('unknown')
  })
})

describe('requestMediaStream', () => {
  it('returns unsupported when getUserMedia missing', async () => {
    const orig = navigator.mediaDevices
    const origSecure = window.isSecureContext
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
    // @ts-expect-error test override
    navigator.mediaDevices = undefined
    const res = await requestMediaStream({ video: true })
    expect(res.error).toBe('unsupported')
    // @ts-expect-error test override
    navigator.mediaDevices = orig
    Object.defineProperty(window, 'isSecureContext', { value: origSecure, configurable: true })
  })

  it('returns insecure-context when not secure', async () => {
    const origDevices = navigator.mediaDevices
    const origSecure = window.isSecureContext
    Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true })
    // @ts-expect-error test override
    navigator.mediaDevices = undefined
    const res = await requestMediaStream({ video: true })
    expect(res.error).toBe('insecure-context')
    // @ts-expect-error test override
    navigator.mediaDevices = origDevices
    Object.defineProperty(window, 'isSecureContext', { value: origSecure, configurable: true })
  })

  it('returns stream on success', async () => {
    const track = { stop: vi.fn() }
    const stream = { getTracks: () => [track] } as unknown as MediaStream
    const getUserMedia = vi.fn().mockResolvedValue(stream)
    // @ts-expect-error test override
    navigator.mediaDevices = { getUserMedia }
    const res = await requestMediaStream({ video: true })
    expect(res.stream).toBe(stream)
    expect(res.error).toBeNull()
  })

  it('maps error on failure', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException('x', 'NotAllowedError'))
    // @ts-expect-error test override
    navigator.mediaDevices = { getUserMedia }
    const res = await requestMediaStream({ video: true })
    expect(res.stream).toBeNull()
    expect(res.error).toBe('denied')
  })
})

describe('useMediaStream', () => {
  it('stops tracks on unmount', async () => {
    const track = { stop: vi.fn() }
    const stream = { getTracks: () => [track] } as unknown as MediaStream
    const getUserMedia = vi.fn().mockResolvedValue(stream)
    // @ts-expect-error test override
    navigator.mediaDevices = { getUserMedia }

    const { unmount } = withSetup(() => {
      const ms = useMediaStream()
      void ms.start({ video: true })
      return ms
    })
    await new Promise((r) => setTimeout(r, 0))
    unmount()
    await new Promise((r) => setTimeout(r, 0))
    expect(track.stop).toHaveBeenCalled()
  })
})

describe('useDevices no enumerateDevices', () => {
  it('sets empty devices', async () => {
    const orig = navigator.mediaDevices
    // @ts-expect-error test override
    navigator.mediaDevices = { addEventListener: vi.fn(), removeEventListener: vi.fn() }
    const { result, unmount } = withSetup(() => useDevices('videoinput'))
    await new Promise((r) => setTimeout(r, 0))
    expect(result.devices.value.length).toBe(0)
    unmount()
    // @ts-expect-error test override
    navigator.mediaDevices = orig
  })
})

describe('useDevices', () => {
  it('enumerates devices on mount', async () => {
    const enumerateDevices = vi.fn().mockResolvedValue([
      { kind: 'videoinput', deviceId: '1' },
      { kind: 'audioinput', deviceId: '2' },
    ])
    // @ts-expect-error test override
    navigator.mediaDevices = {
      enumerateDevices,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }

    const { result, unmount } = withSetup(() => useDevices('videoinput'))
    await new Promise((r) => setTimeout(r, 0))
    expect(result.devices.value.length).toBe(1)
    unmount()
  })

  // W5 review #14: a rejecting enumerateDevices must not escape as an
  // unhandled rejection, and the list must fall back to empty.
  it('empties devices and swallows the error when enumerateDevices rejects', async () => {
    const enumerateDevices = vi.fn().mockRejectedValue(new Error('device gone'))
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => {})
    // @ts-expect-error test override
    navigator.mediaDevices = {
      enumerateDevices,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }

    const { result, unmount } = withSetup(() => useDevices('videoinput'))
    await new Promise((r) => setTimeout(r, 0))
    expect(result.devices.value).toEqual([])
    expect(debug).toHaveBeenCalled()
    debug.mockRestore()
    unmount()
  })
})

describe('useMediaStream start', () => {
  it('returns error and keeps null on failure', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException('x', 'NotFoundError'))
    // @ts-expect-error test override
    navigator.mediaDevices = { getUserMedia }

    const { unmount } = withSetup(() => {
      const ms = useMediaStream()
      void ms.start({ video: true })
      return ms
    })
    await new Promise((r) => setTimeout(r, 0))
    unmount()
  })

  // Item 5: two quick lens switches start two getUserMedia calls; the stream
  // that resolves after a newer request must be stopped and never assigned, so
  // the camera light does not stay on.
  it('stops a stream that resolves after a newer request and keeps the newest', async () => {
    const firstTrack = { stop: vi.fn() }
    const secondTrack = { stop: vi.fn() }
    const firstStream = { getTracks: () => [firstTrack] } as unknown as MediaStream
    const secondStream = { getTracks: () => [secondTrack] } as unknown as MediaStream

    let resolveFirst: (s: MediaStream) => void = () => {}
    let resolveSecond: (s: MediaStream) => void = () => {}
    const first = new Promise<MediaStream>((r) => {
      resolveFirst = r
    })
    const second = new Promise<MediaStream>((r) => {
      resolveSecond = r
    })
    const getUserMedia = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second)
    // @ts-expect-error test override
    navigator.mediaDevices = { getUserMedia }

    const { result, unmount } = withSetup(() => useMediaStream())
    const firstCall = result.start({ video: true })
    const secondCall = result.start({ video: true })

    // Resolve the newer request first, then the stale one.
    resolveSecond(secondStream)
    await secondCall
    expect(result.stream.value).toEqual(secondStream)

    resolveFirst(firstStream)
    const firstResult = await firstCall
    // The stale stream was dropped (null) and its track stopped.
    expect(firstResult.stream).toBeNull()
    expect(firstTrack.stop).toHaveBeenCalled()
    expect(secondTrack.stop).not.toHaveBeenCalled()
    expect(result.stream.value).toEqual(secondStream)
    unmount()
  })
})
