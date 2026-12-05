export type ThemeMode = 'system' | 'dark' | 'light'

export const THEME_KEY = 'pc-test-online:theme'

/** Read the stored theme mode, tolerating a missing or hostile localStorage. */
export function readStoredThemeMode(): ThemeMode | null {
  try {
    const stored = localStorage.getItem(THEME_KEY)
    if (stored === 'system' || stored === 'dark' || stored === 'light') return stored
  } catch {
    /* storage unavailable */
  }
  return null
}

/**
 * Resolve the concrete theme ('dark' | 'light') to paint before the first render.
 *
 * 'system' and a missing value both follow the OS preference: tokens.css only
 * defines dark on `:root, [data-theme='dark']` and light on `[data-theme='light']`,
 * so writing data-theme="system" would match neither block and leave light-theme
 * users on the dark defaults.
 */
export function resolveInitialTheme(
  mode: ThemeMode | null,
  prefersDark: boolean,
): 'dark' | 'light' {
  if (mode === 'dark' || mode === 'light') return mode
  return prefersDark ? 'dark' : 'light'
}

/** Resolve the theme and write it to <html data-theme> before the app mounts. */
export function applyInitialTheme(
  mode: ThemeMode | null = readStoredThemeMode(),
  prefersDark: boolean = window.matchMedia('(prefers-color-scheme: dark)').matches,
): 'dark' | 'light' {
  const resolved = resolveInitialTheme(mode, prefersDark)
  document.documentElement.setAttribute('data-theme', resolved)
  return resolved
}
