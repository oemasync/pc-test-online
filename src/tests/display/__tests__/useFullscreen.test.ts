import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useFullscreen } from '../useFullscreen'

describe('useFullscreen', () => {
  it('sets unavailable when requestFullscreen is missing', async () => {
    const target = ref<HTMLElement | null>(null)
    const { unavailable, request } = useFullscreen(target)
    const element = document.createElement('div')
    Object.defineProperty(element, 'requestFullscreen', {
      configurable: true,
      value: undefined,
    })
    target.value = element

    await request()

    expect(unavailable.value).toBe(true)
  })

  it('sets unavailable when requestFullscreen rejects', async () => {
    const target = ref<HTMLElement | null>(null)
    const { unavailable, request } = useFullscreen(target)
    const element = document.createElement('div')
    Object.defineProperty(element, 'requestFullscreen', {
      configurable: true,
      value: vi.fn().mockRejectedValue(new Error('unavailable')),
    })
    target.value = element

    await request()

    expect(unavailable.value).toBe(true)
  })

  it('stays available when requestFullscreen resolves into real fullscreen', async () => {
    const target = ref<HTMLElement | null>(null)
    const { active, unavailable, request } = useFullscreen(target)
    const element = document.createElement('div')
    document.body.append(element)
    Object.defineProperty(element, 'requestFullscreen', {
      configurable: true,
      value: vi.fn(() => {
        Object.defineProperty(document, 'fullscreenElement', {
          configurable: true,
          value: element,
        })
        return Promise.resolve()
      }),
    })
    target.value = element

    await request()

    expect(unavailable.value).toBe(false)
    expect(active.value).toBe(true)
    delete (document as { fullscreenElement?: Element }).fullscreenElement
    element.remove()
  })

  it('does not report active when the request resolves without entering fullscreen', async () => {
    // A stubbed or silently-refused request resolves but leaves the document
    // as it was. Reporting active would raise the fixed full-viewport stage
    // over the page and hide the tab strip (e2e/display.spec.ts drives a stub
    // exactly like this).
    const target = ref<HTMLElement | null>(null)
    const { active, unavailable, request } = useFullscreen(target)
    const element = document.createElement('div')
    Object.defineProperty(element, 'requestFullscreen', {
      configurable: true,
      value: vi.fn().mockResolvedValue(undefined),
    })
    target.value = element

    await request()

    expect(active.value).toBe(false)
    // Desktop's caller (FullscreenRunner) shows its unavailable note only from
    // this flag; a resolve-without-fullscreen that leaves it false made the
    // desktop refusal silent — no fullscreen, no note. It must read as a
    // refusal; the touch profile's overlay depends on the same flag.
    expect(unavailable.value).toBe(true)
  })

  it('reports active when the document really entered fullscreen', async () => {
    const target = ref<HTMLElement | null>(null)
    const { active, request } = useFullscreen(target)
    const element = document.createElement('div')
    document.body.append(element)
    Object.defineProperty(element, 'requestFullscreen', {
      configurable: true,
      value: vi.fn(() => {
        Object.defineProperty(document, 'fullscreenElement', {
          configurable: true,
          value: element,
        })
        return Promise.resolve()
      }),
    })
    target.value = element

    await request()

    expect(active.value).toBe(true)
    delete (document as { fullscreenElement?: Element }).fullscreenElement
    element.remove()
  })
})
