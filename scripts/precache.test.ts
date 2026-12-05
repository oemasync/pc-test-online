import { describe, expect, it } from 'vitest'
import { isPrecached, precacheUrl } from './precache.ts'

describe('precache manifest selection', () => {
  it('precaches the app shell and hashed assets', () => {
    expect(isPrecached('index.html', '/pc-test-online/')).toBe(true)
    expect(isPrecached('assets/index-BiDshxVz.js', '/pc-test-online/')).toBe(true)
    expect(isPrecached('manifest.webmanifest', '/pc-test-online/')).toBe(true)
    expect(isPrecached('sw.js', '/pc-test-online/')).toBe(false)
  })

  it('never precaches the worker itself, source maps or the vite temp dir', () => {
    expect(isPrecached('sw.js', '/')).toBe(false)
    expect(isPrecached('assets/index-BiDshxVz.js.map', '/pc-test-online/')).toBe(false)
    expect(isPrecached('.vite/deps/vue.js', '/pc-test-online/')).toBe(false)
  })

  // The bug this guards: Pages does not serve dotfiles, so a manifest entry for
  // one 404s and cache.addAll() rejects — which kills install and with it the
  // whole service worker (the app still loads, but never works offline).
  it('never precaches dotfiles, which GitHub Pages does not serve', () => {
    expect(isPrecached('.nojekyll', '/pc-test-online/')).toBe(false)
    expect(isPrecached('.nojekyll', '/')).toBe(false)
    expect(isPrecached('assets/.hidden.js', '/pc-test-online/')).toBe(false)
  })

  it('builds manifest URLs under the base', () => {
    expect(precacheUrl('assets/index.js', '/pc-test-online/')).toBe(
      '/pc-test-online/assets/index.js',
    )
    expect(precacheUrl('index.html', '/')).toBe('/index.html')
  })
})
