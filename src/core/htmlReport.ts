export function escapeHtml(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value)
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** R1: every same-origin stylesheet the page actually uses, as text. */
export function collectCss(doc: Document): string {
  const chunks: string[] = []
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
    for (const rule of Array.from(rules)) chunks.push(rule.cssText)
  }
  return chunks.join('\n')
}

const FONT_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g

/** R1: the @font-face files the page uses, inlined as data: URLs. */
export async function inlineFonts(
  css: string,
  fetcher: (url: string) => Promise<string | null>,
): Promise<string> {
  const urls = new Set<string>()
  for (const match of css.matchAll(FONT_URL)) {
    const raw = match[2]?.trim()
    if (!raw || raw.startsWith('data:')) continue
    urls.add(raw)
  }
  const replacements = new Map<string, string>()
  for (const raw of urls) {
    const absolute = new URL(raw, 'http://localhost/').toString()
    const data = await fetcher(absolute)
    if (data) replacements.set(raw, data)
  }
  let out = css
  for (const [raw, data] of replacements) {
    out = out.split(`url(${raw})`).join(`url(${data})`)
    out = out.split(`url('${raw}')`).join(`url('${data}')`)
    out = out.split(`url("${raw}")`).join(`url("${data}")`)
  }
  return out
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

  return `<!doctype html>
<html lang="${escapeHtml(opts.locale)}"${themeAttr}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(opts.title)}</title>
<style>
${fontCss}
${collectCss(doc)}
:root { color-scheme: ${opts.theme === 'light' ? 'light' : 'dark'}; }
body { margin: 0; background: ${opts.background}; color: ${opts.color}; }
.report-export { max-width: ${opts.maxWidth}; margin: 0 auto; padding: 24px; }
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
  const fontCss = await inlineFonts(collectCss(doc), fetchFontData)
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
