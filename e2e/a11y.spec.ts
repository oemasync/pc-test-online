import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { walkPage } from './scroll'

const MODULES = [
  'benchmark',
  'gamepad',
  'webcam',
  'touch',
  'battery',
  'system',
  'display',
  'sensors',
  'mouse',
  'speakers',
  'microphone',
  'keyboard',
]

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa']

/**
 * The page must reach its settled state before a scan measures it: the theme is
 * applied on mount and every colour transitions to it, so a scan that runs during
 * that window measures blends the settled page never shows (measured on /kit
 * (light) at 3.33:1 for #89898f on #fafafa, a 58% blend of the dark #a1a1aa and
 * the light #67676f text-3 tokens). The settled condition is the page's own:
 * body's computed colour equals the --color-text token, which is only true once
 * the transition has finished. Two frames are painted first so a transition that
 * has not been created yet is still caught.
 *
 * The wait is deliberately unguarded: a timeout here is a product defect (a page
 * that never settles) or a broken wait, and swallowing it turns both into a
 * green scan of a mid-transition page.
 */
async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') !== null)
  await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  await page.waitForFunction(() => {
    const token = getComputedStyle(document.documentElement).getPropertyValue('--color-text').trim()
    const hex = token.replace('#', '')
    if (hex.length !== 6) return false
    const rgb = `rgb(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)})`
    return getComputedStyle(document.body).color === rgb
  })
  await page.evaluate(() => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
}

async function runAxe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  return results.violations
}

// The scans are CPU-bound and this host is shared: the default 30s budget is
// consumed by axe itself on a loaded machine, which reads as a violation-free
// timeout rather than a finding. The assertions are unchanged.
test.setTimeout(180_000)

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`a11y ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
    })

    test('/', async ({ page }) => {
      await page.goto('/')
      await settle(page)
      const v = await runAxe(page)
      expect(v, JSON.stringify(v, null, 2)).toEqual([])
    })

    test('/summary', async ({ page }) => {
      await page.goto('/summary')
      await settle(page)
      const v = await runAxe(page)
      expect(v, JSON.stringify(v, null, 2)).toEqual([])
    })

    test('/kit', async ({ page }) => {
      await page.goto('/kit')
      await settle(page)
      // F2: /kit mounts its sections lazily, so axe would otherwise only scan
      // the ones near the top. Walk the page first so every component is in the
      // DOM for the scan.
      await walkPage(page)
      const v = await runAxe(page)
      expect(v, JSON.stringify(v, null, 2)).toEqual([])
    })

    test('404', async ({ page }) => {
      await page.goto('/this-route-does-not-exist')
      await settle(page)
      const v = await runAxe(page)
      expect(v, JSON.stringify(v, null, 2)).toEqual([])
    })

    for (const id of MODULES) {
      test(`/test/${id}`, async ({ page }) => {
        await page.goto(`/test/${id}`)
        // wait for async module to render its heading or unsupported message
        await Promise.race([
          page.locator('h1').first().waitFor({ state: 'visible', timeout: 10000 }),
          page.locator('button[data-testid="skip-button"]').first().waitFor({ state: 'visible', timeout: 10000 }),
        ])
        // V4: the race above resolves when EITHER selector appears; without this
        // assertion a page that never mounted at all (both waits timing out) was
        // still scanned and could come back "clean".
        const mounted =
          (await page.locator('h1').first().isVisible().catch(() => false)) ||
          (await page.locator('button[data-testid="skip-button"]').first().isVisible().catch(() => false))
        expect(mounted, `/test/${id} never mounted (no h1, no skip button)`).toBe(true)
        await settle(page)
        const v = await runAxe(page)
        expect(v, JSON.stringify(v, null, 2)).toEqual([])
      })
    }
  })
}
