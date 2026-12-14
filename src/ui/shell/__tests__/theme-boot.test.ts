import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readStoredThemeMode, resolveInitialTheme, THEME_KEY } from '../theme'

/**
 * public/theme-boot.js is a byte-for-byte second implementation of the theme
 * resolution: it has to run before any other code, so it cannot import
 * theme.ts. That is exactly the shape where the two copies drift apart silently,
 * so this test pins them together: for every stored value and both OS
 * preferences, the script must write the same data-theme that
 * resolveInitialTheme(readStoredThemeMode(), prefersDark) returns, and it must
 * read the same storage key.
 */
const SCRIPT = readFileSync(resolve(__dirname, '../../../../public/theme-boot.js'), 'utf8')

/** The key the boot script reads, out of its own source. */
function bootKey(): string {
  const match = SCRIPT.match(/(?:var|const|let) KEY = '([^']+)'/)
  const key = match?.[1]
  expect(key, 'the boot script still declares a KEY string').toBeTruthy()
  return key as string
}

/** Run the boot script with a fake window and the real document. */
function runBoot(
  stored: string | null,
  prefersDark: boolean,
  storageThrows = false,
): string | null {
  const fakeWindow = {
    localStorage: {
      getItem: () => {
        if (storageThrows) throw new Error('denied')
        return stored
      },
    },
    matchMedia: () => ({ matches: prefersDark }),
  }
  // The script is a classic script: it reads window/document as globals.
  new Function('window', 'document', SCRIPT)(fakeWindow, document)
  return document.documentElement.getAttribute('data-theme')
}

/** What theme.ts itself resolves for the same inputs. */
function expectedTheme(stored: string | null, prefersDark: boolean, storageThrows = false): string {
  const spy = vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
    if (storageThrows) throw new Error('denied')
    return stored
  })
  try {
    return resolveInitialTheme(readStoredThemeMode(), prefersDark)
  } finally {
    spy.mockRestore()
  }
}

const STORED: (string | null)[] = ['dark', 'light', 'system', null, 'neon']

describe('public/theme-boot.js parity with theme.ts', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-theme')
    vi.restoreAllMocks()
  })

  it('reads the same storage key as theme.ts', () => {
    expect(bootKey()).toBe(THEME_KEY)
  })

  for (const stored of STORED) {
    for (const prefersDark of [false, true]) {
      it(`writes ${resolveInitialTheme(stored as never, prefersDark)} for stored=${String(stored)} prefersDark=${prefersDark}`, () => {
        const expected = expectedTheme(stored, prefersDark)
        expect(runBoot(stored, prefersDark)).toBe(expected)
      })
    }
  }

  for (const prefersDark of [false, true]) {
    it(`falls back to the OS for stored=throwing prefersDark=${prefersDark}`, () => {
      const expected = expectedTheme(null, prefersDark, true)
      expect(runBoot(null, prefersDark, true)).toBe(expected)
    })
  }

  it('never writes "system" as the theme', () => {
    for (const stored of STORED) {
      for (const prefersDark of [false, true]) {
        expect(runBoot(stored, prefersDark)).not.toBe('system')
      }
    }
  })
})
