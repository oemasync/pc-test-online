import fs from 'node:fs'

/**
 * Replace a placeholder in the built index.html with real asset tags.
 *
 * Hashed asset names only exist once Vite has written the bundle, so the font
 * preloads cannot be hand-written into index.html - the placeholder is filled
 * in `closeBundle`, after the assets are emitted and before the precache
 * manifest is computed, so the injected tags are themselves precached.
 *
 * This is a build-time helper: it is imported by vite.config.ts and never
 * shipped to the browser.
 *
 * Returns the number of tags injected (0 when there was nothing to do).
 */
export function injectIntoHtml(htmlPath: string, placeholder: string, tags: string[]): number {
  if (tags.length === 0 || !fs.existsSync(htmlPath)) return 0
  const html = fs.readFileSync(htmlPath, 'utf8')
  if (!html.includes(placeholder)) return 0
  fs.writeFileSync(htmlPath, html.replace(placeholder, tags.join('\n')))
  return tags.length
}
