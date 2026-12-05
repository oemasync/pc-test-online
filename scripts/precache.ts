// Which dist files belong in the service worker's precache manifest.
//
// GitHub Pages does not serve dotfiles: the published site excludes them (that
// is what .nojekyll itself is), so a manifest entry for one 404s. `install`
// uses cache.addAll(), which rejects if ANY entry fails, so a single dotfile
// entry silently kills the whole service worker — the app still works, but
// offline support never installs and `getRegistrations()` stays empty. Dotfiles
// are never fetched at runtime either, so they are simply not precached.

/** The manifest URL for a dist-relative file under `base`. */
export function precacheUrl(file: string, base: string): string {
  return `${base}${file}`
}

/** True when a dist-relative file (e.g. `assets/x.js`, `.nojekyll`) is precached. */
export function isPrecached(file: string, base: string): boolean {
  const url = precacheUrl(file, base)
  // The worker itself is fetched by the browser, never from the cache.
  if (url === precacheUrl('sw.js', base)) return false
  // Source maps are for debugging only.
  if (url.endsWith('.map')) return false
  // Vite's temp dir.
  if (url.startsWith(precacheUrl('.vite/', base))) return false
  // Dotfiles: not served by Pages, never fetched at runtime.
  if (file.split('/').some((segment) => segment.startsWith('.'))) return false
  return true
}
