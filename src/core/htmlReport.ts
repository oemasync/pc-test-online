export function escapeHtml(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value)
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatMs(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

function formatDate(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(iso),
    )
  } catch {
    return iso
  }
}

import type { ReportV2 } from './report'
import { MAX_DETAIL_ROWS, detailLabel, detailValueText } from './reportDetails'

export function renderHtmlReport(
  report: ReportV2,
  t: (key: string, params?: Record<string, unknown>) => string,
  locale: string,
): string {
  const title = escapeHtml(t('app.title') || 'PC Test Online')
  const created = formatDate(report.createdAt, locale)
  const env = report.environment
  const envLine = env
    ? `${escapeHtml(env.browser.name)} ${escapeHtml(env.browser.version)} · ${escapeHtml(env.os.name)} ${escapeHtml(env.os.version)} · ${env.screen.width}×${env.screen.height} · ${env.cores ?? '?'} cores · ${env.memoryGb ?? '?'} GB`
    : ''

  const score = report.score
  const scoreBlock =
    score.score === null
      ? `<p class="no-data">${escapeHtml(t('score.noData'))}</p>`
      : `<div class="score-num">${score.score}</div><div class="grade">${escapeHtml(t('score.grade', { grade: score.grade }))}</div>`

  const summary = escapeHtml(
    t('score.summary', {
      passed: score.passed,
      failed: score.failed,
      skipped: score.skipped,
      untested: score.untested,
    }),
  )

  const statusLabel = (status: string): string => {
    const key = `status.${status}`
    const v = t(key)
    return v && v !== key ? v : status
  }

  const toneColor = (tone?: string): string => {
    switch (tone) {
      case 'success':
        return '#3ddc84'
      case 'danger':
        return '#ff5d5d'
      case 'warning':
        return '#ffb020'
      case 'info':
        return '#38bdf8'
      default:
        return '#e9edf2'
    }
  }

  const cards = report.results
    .map((r) => {
      const metricsRows = (r.metrics ?? [])
        .map((m) => {
          const label = escapeHtml(t(m.labelKey))
          const val = escapeHtml(m.value)
          const unit = m.unit ? ` ${escapeHtml(m.unit)}` : ''
          const color = toneColor(m.tone)
          return `<tr><td>${label}</td><td style="color:${color}">${val}${unit}</td></tr>`
        })
        .join('')
      const metricsTable = metricsRows
        ? `<table class="metrics"><tbody>${metricsRows}</tbody></table>`
        : ''
      const detailsRows = Object.entries(r.details ?? {})
        .slice(0, MAX_DETAIL_ROWS)
        .map(([key, value]) => {
          const label = escapeHtml(detailLabel(key, t))
          const val = escapeHtml(detailValueText(value, locale, t))
          return `<tr><td>${label}</td><td>${val}</td></tr>`
        })
        .join('')
      const detailsTable = detailsRows
        ? `<h3 class="details-title">${escapeHtml(t('report.detailsTitle'))}</h3><table class="metrics details"><tbody>${detailsRows}</tbody></table>`
        : ''
      const note = r.note ? `<p class="note">${escapeHtml(r.note)}</p>` : ''
      return `<article class="card">
        <header><h2>${escapeHtml(t(r.titleKey))}</h2><span class="status status-${escapeHtml(r.status)}">${escapeHtml(statusLabel(r.status))}</span></header>
        <p class="time">${escapeHtml(formatMs(r.activeMs ?? r.durationMs ?? 0))}</p>
        ${metricsTable}
        ${detailsTable}
        ${note}
      </article>`
    })
    .join('\n')

  return `<!doctype html>
<html lang="${escapeHtml(locale)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #0b0d10; color: #e9edf2; }
  .wrap { max-width: 960px; margin: 0 auto; padding: 24px; }
  header.page { margin-bottom: 24px; }
  h1 { font-size: 28px; margin: 0 0 4px; color: #fafafa; }
  .meta { color: #9aa3ad; font-size: 13px; }
  .score { background: #12151a; border-radius: 12px; padding: 24px; text-align: center; margin-bottom: 16px; }
  .score-num { font-size: 64px; font-weight: 700; color: #fafafa; }
  .grade { font-size: 20px; color: #3ddc84; }
  .no-data { color: #9aa3ad; }
  .summary { text-align: center; margin-bottom: 24px; color: #9aa3ad; }
  .card { background: #12151a; border-radius: 12px; padding: 16px; margin-bottom: 12px; break-inside: avoid; }
  .card header { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .card h2 { font-size: 16px; margin: 0; }
  .status { font-size: 12px; padding: 2px 8px; border-radius: 999px; background: #0b0d10; }
  .status-passed { color: #3ddc84; }
  .status-failed { color: #ff5d5d; }
  .status-skipped { color: #ffb020; }
  .status-pending, .status-running { color: #9aa3ad; }
  .time { color: #9aa3ad; font-size: 13px; margin: 8px 0; }
  .metrics { width: 100%; border-collapse: collapse; font-size: 13px; }
  .metrics td { padding: 4px 0; }
  .metrics td:last-child { text-align: right; }
  .details-title { font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; color: #9aa3ad; margin: 12px 0 4px; }
  .metrics.details td:last-child { font-family: ui-monospace, 'Cascadia Code', Consolas, monospace; }
  .note { color: #ff5d5d; font-size: 13px; margin-top: 8px; white-space: pre-wrap; }
  @media print {
    body { background: #fff; color: #000; }
    .card, .score { box-shadow: none; background: #fff; border: 1px solid #ccc; }
    .card { break-inside: avoid; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header class="page">
    <h1>${title}</h1>
    <div class="meta">${escapeHtml(created)}</div>
    ${envLine ? `<div class="meta">${envLine}</div>` : ''}
  </header>
  <section class="score">${scoreBlock}</section>
  <p class="summary">${summary}</p>
  <main>${cards}</main>
</div>
</body>
</html>`
}

export function downloadHtmlReport(
  report: ReportV2,
  t: (key: string, params?: Record<string, unknown>) => string,
  locale: string,
): void {
  const html = renderHtmlReport(report, t, locale)
  const date = new Date().toISOString().slice(0, 10)
  const blob = new Blob([html], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `pc-test-report-${date}.html`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
