import { describe, expect, it } from 'vitest'
import { FIRST_VIEWPORT_FONT_PREFIXES, selectFirstViewportFonts } from './fontPreloads'

describe('selectFirstViewportFonts', () => {
  it('keeps exactly the two first-viewport faces, hashed names included', () => {
    const emitted = [
      'inter-latin-wght-normal-Dx4kXJAl.woff2',
      'jetbrains-mono-latin-wght-normal-B9CIFXIH.woff2',
    ]
    expect(selectFirstViewportFonts(emitted)).toEqual([
      'inter-latin-wght-normal-Dx4kXJAl.woff2',
      'jetbrains-mono-latin-wght-normal-B9CIFXIH.woff2',
    ])
  })

  it('ignores a later font family that is not used by the first viewport', () => {
    const emitted = [
      'inter-latin-wght-normal-Dx4kXJAl.woff2',
      'jetbrains-mono-latin-wght-normal-B9CIFXIH.woff2',
      'space-grotesk-latin-wght-normal-BhU9QXUp.woff2',
    ]
    expect(selectFirstViewportFonts(emitted)).toEqual([
      'inter-latin-wght-normal-Dx4kXJAl.woff2',
      'jetbrains-mono-latin-wght-normal-B9CIFXIH.woff2',
    ])
  })

  it('ignores other subsets and styles of the same families', () => {
    const emitted = [
      'inter-cyrillic-wght-normal-AAAA1111.woff2',
      'inter-latin-wght-italic-AAAA2222.woff2',
      'inter-latin-wght-normal-Dx4kXJAl.woff2',
      'jetbrains-mono-latin-wght-normal-B9CIFXIH.woff2',
    ]
    expect(selectFirstViewportFonts(emitted)).toEqual([
      'inter-latin-wght-normal-Dx4kXJAl.woff2',
      'jetbrains-mono-latin-wght-normal-B9CIFXIH.woff2',
    ])
  })

  it('ignores non-font assets', () => {
    const emitted = ['index-abc123.js', 'index-def456.css', 'logo-abc123.svg']
    expect(selectFirstViewportFonts(emitted)).toEqual([])
  })

  it('returns an empty list when nothing was emitted', () => {
    expect(selectFirstViewportFonts([])).toEqual([])
  })

  it('sorts the result so the injected markup is deterministic', () => {
    const emitted = [
      'jetbrains-mono-latin-wght-normal-B9CIFXIH.woff2',
      'inter-latin-wght-normal-Dx4kXJAl.woff2',
    ]
    expect(selectFirstViewportFonts(emitted)).toEqual([
      'inter-latin-wght-normal-Dx4kXJAl.woff2',
      'jetbrains-mono-latin-wght-normal-B9CIFXIH.woff2',
    ])
  })

  it('exposes the two prefixes the selection is built on', () => {
    expect([...FIRST_VIEWPORT_FONT_PREFIXES]).toEqual([
      'inter-latin-wght-normal',
      'jetbrains-mono-latin-wght-normal',
    ])
  })
})
