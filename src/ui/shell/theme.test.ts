import { describe, expect, it, afterEach, vi } from 'vitest'
import { applyInitialTheme, readStoredThemeMode, resolveInitialTheme, THEME_KEY } from './theme'

describe('resolveInitialTheme', () => {
  it('keeps an explicit dark choice', () => {
    expect(resolveInitialTheme('dark', false)).toBe('dark')
    expect(resolveInitialTheme('dark', true)).toBe('dark')
  })

  it('keeps an explicit light choice', () => {
    expect(resolveInitialTheme('light', true)).toBe('light')
    expect(resolveInitialTheme('light', false)).toBe('light')
  })

  it('follows the OS when the mode is system', () => {
    expect(resolveInitialTheme('system', true)).toBe('dark')
    expect(resolveInitialTheme('system', false)).toBe('light')
  })

  it('follows the OS when nothing is stored', () => {
    expect(resolveInitialTheme(null, true)).toBe('dark')
    expect(resolveInitialTheme(null, false)).toBe('light')
  })
})

describe('applyInitialTheme', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-theme')
    vi.restoreAllMocks()
  })

  it('writes dark for a stored dark mode', () => {
    expect(applyInitialTheme('dark', false)).toBe('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })

  it('writes light for a stored light mode', () => {
    expect(applyInitialTheme('light', true)).toBe('light')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })

  it('resolves system through the OS preference instead of writing "system"', () => {
    expect(applyInitialTheme('system', false)).toBe('light')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(applyInitialTheme('system', true)).toBe('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })

  it('falls back to the OS when storage is unavailable', () => {
    const spy = vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    try {
      expect(readStoredThemeMode()).toBeNull()
      expect(applyInitialTheme(undefined, false)).toBe('light')
      expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    } finally {
      spy.mockRestore()
    }
  })

  it('ignores a junk stored value', () => {
    const spy = vi.spyOn(window.localStorage, 'getItem').mockReturnValue('neon')
    try {
      expect(readStoredThemeMode()).toBeNull()
      expect(applyInitialTheme(undefined, true)).toBe('dark')
    } finally {
      spy.mockRestore()
    }
  })

  it('reads the stored value from the theme key', () => {
    localStorage.setItem(THEME_KEY, 'light')
    expect(readStoredThemeMode()).toBe('light')
    localStorage.removeItem(THEME_KEY)
  })
})
