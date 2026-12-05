import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

/**
 * Performance regression budgets.
 *
 * These are deliberately LOOSE. The host this suite runs on is shared and often
 * heavily loaded, so a tight millisecond budget would be flaky rather than
 * useful. What is asserted is the class of regression that a build change can
 * actually cause:
 *
 *   - CLS stays under 0.1 on the two routes that ship content above the fold.
 *     The fonts used to swap in after the first paint and reflow the hero
 *     (0.054 on /), and the lazily-imported history module used to insert a
 *     section on /report (0.077, and 0.1379 before the section reserved its
 *     box). Both are now preloaded/loaded with the document, so a build change
 *     that drops the font preload or re-splits the history module out of the
 *     route chunk shows up here.
 *   - The entry chunk stays under the size-check budget. Reading the budget from
 *     scripts/size-check.mjs keeps this from drifting away from the real gate.
 *   - Nothing is requested from a third-party origin: the app is static and
 *     self-contained (fonts are self-hosted), so a cross-origin request means a
 *     new external dependency crept in.
 */

const CLS_BUDGET = 0.1

const ROUTES = ['/', '/test/keyboard', '/report']

/** Read ENTRY_BUDGET_GZIP out of scripts/size-check.mjs (single source). */
function entryBudgetGzip(): number {
  const source = fs.readFileSync('scripts/size-check.mjs', 'utf8')
  const match = /ENTRY_BUDGET_GZIP\s*=\s*(\d+)/.exec(source)
  if (!match) throw new Error('ENTRY_BUDGET_GZIP not found in scripts/size-check.mjs')
  return Number(match[1])
}

test.describe('perf budgets', () => {
  for (const route of ROUTES) {
    test(`${route} keeps CLS under ${CLS_BUDGET} and stays same-origin`, async ({ page }) => {
      const crossOrigin: string[] = []
      page.on('request', (request) => {
        const url = request.url()
        if (url.startsWith('http') && !url.startsWith('http://localhost:')) crossOrigin.push(url)
      })

      // Observe layout shifts from the very first frame.
      await page.addInitScript(() => {
        const w = window as unknown as { __perfCls: number }
        w.__perfCls = 0
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean }
            if (!shift.hadRecentInput) w.__perfCls += shift.value
          }
        }).observe({ type: 'layout-shift', buffered: true })
      })

      await page.goto(route)
      await page.locator('h1').first().waitFor({ state: 'visible' })
      // Let late content (fonts, lazy chunks) land so the shift is counted.
      await page.waitForTimeout(1500)

      const cls = await page.evaluate(
        () => (window as unknown as { __perfCls: number }).__perfCls,
      )
      expect(cls, `CLS on ${route}`).toBeLessThan(CLS_BUDGET)
      expect(crossOrigin, `cross-origin requests on ${route}`).toEqual([])
    })
  }

  test('entry chunk stays within the size-check budget', async () => {
    const manifestPath = path.join('dist', '.vite', 'manifest.json')
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<
      string,
      { isEntry?: boolean; file: string }
    >
    const entries = Object.values(manifest).filter((e) => e.isEntry)
    expect(entries.length, 'entry chunks in the manifest').toBeGreaterThan(0)

    const budget = entryBudgetGzip()
    for (const entry of entries) {
      // The manifest's `file` is already relative to dist (e.g. "assets/index-x.js").
      const size = zlib.gzipSync(fs.readFileSync(path.join('dist', entry.file))).length
      expect(size, `entry ${entry.file} gzip bytes (budget ${budget})`).toBeLessThanOrEqual(budget)
    }
  })
})