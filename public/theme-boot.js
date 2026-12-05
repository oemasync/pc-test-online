/*
 * Runs synchronously in <head>, before the stylesheet and before the app
 * bundle. Its only job is to write <html data-theme> so the FIRST painted
 * frame already carries the final theme.
 *
 * Why this file exists: main.ts used to be the only writer, so the HTML
 * painted with tokens.css's dark defaults (defined on :root) until the
 * module graph had downloaded and executed. In light mode that is a dark
 * page for the first 20-60ms (longer on a cold load) - the flash users see.
 * The theme-booting guard in base.css stops that window from *animating*,
 * but it cannot stop the wrong colour from being painted once.
 *
 * Keep this in sync with src/ui/shell/theme.ts (THEME_KEY, the accepted
 * values, and the system -> prefers-color-scheme resolution). It is a plain
 * classic script (no modules, no build step) because the CSP is script-src
 * 'self'.
 */
;(function () {
  var KEY = 'pc-test-online:theme'
  var mode = null
  try {
    mode = window.localStorage.getItem(KEY)
  } catch {
    /* storage unavailable: fall through to the OS preference */
  }
  if (mode !== 'dark' && mode !== 'light' && mode !== 'system') mode = null
  var prefersDark
  try {
    prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  } catch {
    prefersDark = false
  }
  var resolved = mode === 'dark' || mode === 'light' ? mode : prefersDark ? 'dark' : 'light'
  document.documentElement.setAttribute('data-theme', resolved)
})()
