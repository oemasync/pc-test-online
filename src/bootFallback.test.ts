import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderFallback } from './bootFallback'

/* W5 review #2: the fallback must render with the boot guard off, stay CSP-safe
   (no inline style attributes, no innerHTML-built markup) and offer a reload. */

describe('renderFallback', () => {
  beforeEach(() => {
    document.documentElement.className = 'theme-booting'
    document.getElementById('app')?.remove()
    document.body.replaceChildren(Object.assign(document.createElement('div'), { id: 'app' }))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('logs, clears theme-booting and renders a static message', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderFallback(new Error('chunk 404'))

    const root = document.getElementById('app')!
    expect(root.querySelector('.boot-fallback')).not.toBeNull()
    expect(root.textContent).toContain("This page couldn't start")
    expect(root.querySelector('[role="alert"]')).not.toBeNull()
    expect(document.documentElement.classList.contains('theme-booting')).toBe(false)
    expect(errSpy).toHaveBeenCalled()
  })

  it('is CSP-safe: no inline style attributes anywhere in the fallback', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderFallback(new Error('boom'))
    expect(document.getElementById('app')!.querySelector('[style]')).toBeNull()
  })

  it('the retry button reloads the page', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    renderFallback(new Error('boom'))

    const retry = document
      .getElementById('app')!
      .querySelector('.boot-fallback__retry') as HTMLButtonElement
    expect(retry.tagName).toBe('BUTTON')
    retry.click()
    expect(reload).toHaveBeenCalled()
  })

  it('does nothing when #app is missing', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    document.getElementById('app')!.remove()
    expect(() => renderFallback(new Error('boom'))).not.toThrow()
    // the guard is still cleared: a hidden page is worse than a blank one
    expect(document.documentElement.classList.contains('theme-booting')).toBe(false)
    errSpy.mockRestore()
  })
})
