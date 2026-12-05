/**
 * Which emitted font files are worth a `<link rel="preload">`.
 *
 * Only the two latin-subset variable faces the first viewport paints with:
 * Inter for body and hero copy, JetBrains Mono for the numeric readouts.
 * Everything else in `dist/assets` (other subsets, other families, italics) is
 * discovered later and must stay lazy - preloading a face the first viewport
 * never uses costs bytes on the critical path for nothing.
 *
 * The names are matched by prefix because Vite appends a content hash:
 * `inter-latin-wght-normal.woff2` is emitted as
 * `inter-latin-wght-normal-Dx4kXJAl.woff2`.
 */
export const FIRST_VIEWPORT_FONT_PREFIXES = [
  'inter-latin-wght-normal',
  'jetbrains-mono-latin-wght-normal',
] as const

/**
 * Pure selection step: emitted asset file names in, first-viewport font file
 * names out (sorted, so the injected markup is deterministic).
 */
export function selectFirstViewportFonts(emitted: readonly string[]): string[] {
  return emitted
    .filter(
      (file) =>
        file.endsWith('.woff2') &&
        FIRST_VIEWPORT_FONT_PREFIXES.some((prefix) => file.startsWith(prefix)),
    )
    .sort()
}
