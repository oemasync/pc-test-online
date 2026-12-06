export function escapeHtml(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value)
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** A stylesheet plus the base URL its relative url() values resolve against. */
export interface CssSheet {
  css: string
  base: string
}

/** R1: every same-origin stylesheet the page actually uses, deduped by href. */
export function collectCssSheets(doc: Document): CssSheet[] {
  const seenHrefs = new Set<string>()
  const seenSheets = new WeakSet<CSSStyleSheet>()
  const seenText = new Set<string>()
  const sheets: CssSheet[] = []
  for (const sheet of Array.from(doc.styleSheets)) {
    let rules: CSSRuleList | null
    try {
      rules = sheet.cssRules
    } catch {
      // A cross-origin sheet throws on cssRules; the app serves its own, so
      // skipping is the honest fallback rather than a broken export.
      continue
    }
    if (!rules) continue
    // Vite emits one <link> per chunk and the dev server can list the same sheet
    // twice; keying on href (or object identity for inline sheets) drops the
    // duplicate instead of doubling every rule in the export.
    if (sheet.href ? seenHrefs.has(sheet.href) : seenSheets.has(sheet)) continue
    if (sheet.href) seenHrefs.add(sheet.href)
    else seenSheets.add(sheet)
    // The same rules can also arrive under a second href (a <link> plus an
    // injected copy); keying on the text as well keeps the export single-copy.
    const text = Array.from(rules)
      .map((rule) => rule.cssText)
      .join('\n')
    if (seenText.has(text)) continue
    seenText.add(text)
    sheets.push({ css: text, base: sheet.href ?? doc.baseURI })
  }
  return sheets
}

/**
 * The @font-face blocks, removed. The exporter emits the inlined set from
 * `inlineFonts` instead, so keeping the raw rules would print every face twice
 * (once with its /assets/ url, once with the data: URL).
 */
export function stripFontFaces(css: string): string {
  return css
    .split('@font-face')
    .map((part, i) => (i === 0 ? part : part.replace(/^[^}]*}\s*/, '')))
    .join('')
}

/** R1: the same sheets as one string, for callers that only need the text. */
export function collectCss(doc: Document): string {
  return collectCssSheets(doc)
    .map((sheet) => sheet.css)
    .join('\n')
}

const FONT_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g

/** Only these faces are embedded: the two the app actually renders with. */
const USED_FAMILIES = ['Inter Variable', 'JetBrains Mono Variable']

function isUsedFace(css: string): boolean {
  return USED_FAMILIES.some((family) => css.includes(`font-family: "${family}"`))
}

/**
 * R1: the @font-face files the page uses, inlined as data: URLs. Each url() is
 * resolved against its own sheet's href so it also works under a BASE_PATH.
 */
export async function inlineFonts(
  sheets: CssSheet[],
  fetcher: (url: string) => Promise<string | null>,
): Promise<string> {
  const blocks = sheets.map((sheet) => ({
    base: sheet.base,
    css: sheet.css
      .split('@font-face')
      .map((part, i) => (i === 0 ? part : `@font-face${part}`))
      .filter((part) => !part.includes('@font-face') || isUsedFace(part))
      .join('\n'),
  }))

  const replacements = new Map<string, string>()
  for (const block of blocks) {
    for (const match of block.css.matchAll(FONT_URL)) {
      const raw = match[2]?.trim()
      if (!raw || raw.startsWith('data:')) continue
      const absolute = new URL(raw, block.base).toString()
      if (replacements.has(raw)) continue
      const data = await fetcher(absolute)
      if (data) replacements.set(raw, data)
    }
  }

  const inlined = blocks.map((block) => {
    let css = block.css
    for (const match of css.matchAll(FONT_URL)) {
      const raw = match[2]?.trim()
      if (!raw || raw.startsWith('data:')) continue
      const data = replacements.get(raw)
      if (data) css = css.split(raw).join(data)
    }
    return css
  })
  return inlined.join('\n')
}

export interface SnapshotOptions {
  /** <html lang> for the exported document. */
  locale: string
  /** Document title, without the app name. */
  title: string
  /** Footer line: "Exported from PC Test Online · <when>". */
  footer: string
  /** Page background colour, copied from the live page. */
  background: string
  /** Page text colour, copied from the live page. */
  color: string
  /** Centred content max-width, copied from the live page. */
  maxWidth: string
  /** The page container's own padding, so the content starts at the same x. */
  padding: string
  /** data-theme carried over from <html>. */
  theme: string | null
  /** Inlined @font-face CSS. */
  fontCss?: string
}

const OMIT = '[data-export="omit"]'

function stripInteractive(clone: HTMLElement): void {
  clone.querySelectorAll(OMIT).forEach((el) => el.remove())
  clone.querySelectorAll('script, input, textarea, select, button').forEach((el) => el.remove())
  for (const el of Array.from(clone.querySelectorAll('*'))) {
    for (const attr of Array.from(el.attributes)) {
      if (/^on/i.test(attr.name)) el.removeAttribute(attr.name)
    }
  }
  // Vue's comment anchors carry no text; dropping them keeps the file clean.
  for (const node of Array.from(clone.childNodes)) {
    if (node.nodeType === 8) node.remove()
  }
}

function replaceCanvases(clone: HTMLElement, source: HTMLElement): void {
  const sources = Array.from(source.querySelectorAll('canvas'))
  const targets = Array.from(clone.querySelectorAll('canvas'))
  targets.forEach((canvas, i) => {
    // The clone mirrors the source, so index i is the same canvas in both.
    const original = sources[i]!
    const img = document.createElement('img')
    try {
      img.src = original.toDataURL('image/png')
    } catch {
      img.removeAttribute('src')
    }
    img.style.width = canvas.style.width
    img.style.height = canvas.style.height
    img.setAttribute('alt', canvas.getAttribute('aria-label') ?? '')
    canvas.replaceWith(img)
  })
}

/** R1: a standalone HTML document that is the live report, cloned. */
export function snapshotReport(root: HTMLElement, doc: Document, opts: SnapshotOptions): string {
  const clone = root.cloneNode(true) as HTMLElement
  stripInteractive(clone)
  replaceCanvases(clone, root)

  const themeAttr = opts.theme ? ` data-theme="${escapeHtml(opts.theme)}"` : ''
  const fontCss = opts.fontCss ?? ''
  const sheetCss = stripFontFaces(
    collectCssSheets(doc)
      .map((sheet) => sheet.css)
      .join('\n'),
  )

  return `<!doctype html>
<html lang="${escapeHtml(opts.locale)}"${themeAttr}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(opts.title)}</title>
<style>
${fontCss}
${sheetCss}
:root { color-scheme: ${opts.theme === 'light' ? 'light' : 'dark'}; }
body { margin: 0; background: ${opts.background}; color: ${opts.color}; }
/* The clone keeps the page container's own max-width and padding, so the
   wrapper must not add a second gutter: the content would start one padding
   further right than on the live page. The footer repeats the container's
   max-width and padding so it lines up with the content instead of the page
   edge. */
.report-export { max-width: ${opts.maxWidth}; margin: 0 auto; padding: 0; }
.report-export > .report-page { max-width: ${opts.maxWidth}; margin: 0 auto; }
.report-export__footer {
  max-width: ${opts.maxWidth};
  margin: 0 auto;
  padding: ${opts.padding};
}
.report-export__footer { margin-top: 32px; font-size: 12px; opacity: 0.7; }
@media print {
  body { background: #fff; color: #000; }
  .report-export { max-width: none; padding: 0; }
}
</style>
</head>
<body>
<div class="report-export">
${clone.outerHTML}
<p class="report-export__footer">${escapeHtml(opts.footer)}</p>
</div>
</body>
</html>`
}

/** R1: fetch one font file as a data: URL, or null when it cannot be read. */
export async function fetchFontData(url: string): Promise<string | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    const reader = new FileReader()
    const data = await new Promise<string | null>((resolve) => {
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
    return data
  } catch {
    return null
  }
}

export async function downloadHtmlReport(
  root: HTMLElement,
  doc: Document,
  opts: Omit<SnapshotOptions, 'fontCss'>,
): Promise<void> {
  const fontCss = await inlineFonts(collectCssSheets(doc), fetchFontData)
  const html = snapshotReport(root, doc, { ...opts, fontCss })
  const date = new Date().toISOString().slice(0, 10)
  const blob = new Blob([html], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  const a = doc.createElement('a')
  a.href = url
  a.download = `pc-test-report-${date}.html`
  doc.body.appendChild(a)
  a.click()
  doc.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
