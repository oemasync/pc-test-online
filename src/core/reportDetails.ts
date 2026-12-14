/**
 * Formatting for `TestResult.details`, shared by the report page and the HTML
 * export so the two always agree.
 *
 * It lives in its own module (not in `htmlReport.ts`) because the report page
 * imports the exporter dynamically: a static import of `htmlReport.ts` for
 * these helpers would defeat that split and pull the whole exporter into the
 * main chunk.
 */

/** Cap on rendered details rows per card (report page and HTML export agree). */
export const MAX_DETAIL_ROWS = 8

/** Human labels for `details` keys: camelCase split into words, then i18n if known. */
export function detailLabel(key: string, t?: (k: string) => string): string {
  const i18nKey = `report.details.${key}`
  if (t) {
    const v = t(i18nKey)
    if (v && v !== i18nKey) return v
  }
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_.-]+/g, ' ')
    .trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Compact value text for a details leaf. Booleans go through `t` (yes/no). */
function fractionDigits(value: number): number {
  if (Number.isInteger(value)) return 0
  return Math.abs(value) < 10 ? 2 : 1
}

function booleanText(value: boolean, t?: (key: string) => string): string {
  const key = value ? 'testLayout.yes' : 'testLayout.no'
  const v = t ? t(key) : ''
  if (v && v !== key) return v
  return value ? 'Yes' : 'No'
}

export function detailValueText(
  value: string | number | boolean,
  locale: string,
  t?: (key: string) => string,
): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '—'
    const digits = fractionDigits(value)
    return new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)
  }
  if (typeof value === 'boolean') return booleanText(value, t)
  return value.trim() === '' ? '—' : value
}
