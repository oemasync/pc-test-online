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
  await page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  )
  await page.waitForFunction(() => {
    const token = getComputedStyle(document.documentElement).getPropertyValue('--color-text').trim()
    const hex = token.replace('#', '')
    if (hex.length !== 6) return false
    const rgb = `rgb(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)})`
    return getComputedStyle(document.body).color === rgb
  })
  await page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  )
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
          page
            .locator('button[data-testid="skip-button"]')
            .first()
            .waitFor({ state: 'visible', timeout: 10000 }),
        ])
        // V4: the race above resolves when EITHER selector appears; without this
        // assertion a page that never mounted at all (both waits timing out) was
        // still scanned and could come back "clean".
        const mounted =
          (await page
            .locator('h1')
            .first()
            .isVisible()
            .catch(() => false)) ||
          (await page
            .locator('button[data-testid="skip-button"]')
            .first()
            .isVisible()
            .catch(() => false))
        expect(mounted, `/test/${id} never mounted (no h1, no skip button)`).toBe(true)
        await settle(page)
        const v = await runAxe(page)
        expect(v, JSON.stringify(v, null, 2)).toEqual([])
      })
    }
  })
}

/* ---------------------------------------------------------------------------
   Audit w5-a11y additions. The baseline above scans one viewport (1280x720) and
   never exercises the guided flow, the 404 heading tree, target sizes or 320px
   reflow — which is exactly where findings 1, 3, 4 and 5 live.
   --------------------------------------------------------------------------- */

const NARROW = { width: 390, height: 844 }
const NARROWEST = { width: 320, height: 800 }

async function expectNoHorizontalScroll(page: Page, label: string): Promise<void> {
  const m = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))
  expect(
    m.scrollWidth,
    `${label}: horizontal scroll (scrollWidth ${m.scrollWidth} > innerWidth ${m.innerWidth})`,
  ).toBeLessThanOrEqual(m.innerWidth)
}

test.describe('a11y narrow width', () => {
  test('axe is clean at 390px on /, /report and a test page', async ({ page }) => {
    await page.setViewportSize(NARROW)
    for (const path of ['/', '/report', '/test/keyboard']) {
      await page.goto(path)
      await settle(page)
      const v = await runAxe(page)
      expect(v, `${path} at 390px: ${JSON.stringify(v, null, 2)}`).toEqual([])
    }
  })

  test('top-bar and breadcrumb targets are at least 24x24', async ({ page }) => {
    await page.setViewportSize(NARROW)
    await page.goto('/test/keyboard')
    await settle(page)
    const targets = page.locator('.topbar a, .topbar button, .tp-head__crumbs a')
    const n = await targets.count()
    expect(n, 'there are targets to measure').toBeGreaterThan(0)
    for (let i = 0; i < n; i++) {
      const box = await targets.nth(i).boundingBox()
      expect(box, `target ${i} has no box`).not.toBeNull()
      expect(Math.round(box!.width), `target ${i} width`).toBeGreaterThanOrEqual(24)
      expect(Math.round(box!.height), `target ${i} height`).toBeGreaterThanOrEqual(24)
    }
  })

  test('no horizontal scroll at 320px on /, /report and a test page', async ({ page }) => {
    await page.setViewportSize(NARROWEST)
    for (const path of ['/', '/report', '/test/keyboard']) {
      await page.goto(path)
      await settle(page)
      await expectNoHorizontalScroll(page, path)
    }
  })
})

test('guided flow announces its step and stays axe-clean', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start full check' }).click()
  await expect(page).toHaveURL(/\/test\//)

  const guided = page.locator('.tp-head__guided')
  await expect(guided).toBeVisible()
  await expect(guided).toHaveAttribute('role', 'status')
  await expect(guided).toHaveAttribute('aria-live', 'polite')

  await settle(page)
  const v = await runAxe(page)
  expect(v, JSON.stringify(v, null, 2)).toEqual([])
})

test('404 page has an h1', async ({ page }) => {
  await page.goto('/this-route-does-not-exist')
  await settle(page)
  // NotFoundPage now renders a real h1 (w5-a11y finding 2 landed), so there is
  // no skip branch: a missing h1 is a failure.
  await expect(page.locator('h1').first()).toBeVisible()
})

test('route change moves focus to the incoming h1', async ({ page }) => {
  await page.goto('/')
  await settle(page)
  await page.locator('.tabs__item', { hasText: 'Report' }).click()
  await expect(page).toHaveURL(/\/report/)
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('H1')
  const text = await page.evaluate(() => document.activeElement?.textContent ?? '')
  expect(text.toLowerCase()).toContain('report')
})

/* ---------------------------------------------------------------------------
   M3: device emulation. The scans above run at one viewport with the desktop
   profile; a phone or tablet renders a different flow, a drawer rail and a
   different report, so axe has to see those too. The descriptors are spelled
   out rather than spread from `devices[...]` (that carries defaultBrowserType,
   which test.use refuses inside a describe) — the same pattern as
   e2e/profiles.spec.ts. `?device=` pins the profile the emulation detects, so
   the scan never depends on which detection rule fired.
   --------------------------------------------------------------------------- */

const IPHONE_15 = {
  viewport: { width: 393, height: 852 },
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 3,
}
const IPAD_PRO_11 = {
  viewport: { width: 834, height: 1194 },
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  hasTouch: true,
  deviceScaleFactor: 2,
}

// The first test of the phone/tablet flow (flowFor order, see profiles.spec).
const FIRST_FLOW_PAGE = '/test/display'

async function scanPaths(page: Page, paths: string[]): Promise<void> {
  for (const path of paths) {
    await page.goto(path)
    await settle(page)
    const v = await runAxe(page)
    expect(v, `${path}: ${JSON.stringify(v, null, 2)}`).toEqual([])
  }
}

test.describe('a11y device emulation', () => {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`iPhone 15 ${scheme}`, () => {
      test.use(IPHONE_15)

      test.beforeEach(async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme })
      })

      test('axe is clean on /, /report and the first phone test', async ({ page }) => {
        await scanPaths(page, [
          '/?device=phone',
          '/report?device=phone',
          `${FIRST_FLOW_PAGE}?device=phone`,
        ])
      })

      test('the report title names the phone', async ({ page }) => {
        await page.goto('/report?device=phone')
        // settle() first: on a loaded host the report chunk lands well after
        // goto(), and the locator alone measures the pre-render page.
        await settle(page)
        await expect(page.locator('.report-page__title')).toHaveText('Your phone health report')
      })
    })

    test.describe(`iPad Pro 11 ${scheme}`, () => {
      test.use(IPAD_PRO_11)

      test.beforeEach(async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme })
      })

      test('axe is clean on /, /report and the first tablet test', async ({ page }) => {
        await scanPaths(page, [
          '/?device=tablet',
          '/report?device=tablet',
          `${FIRST_FLOW_PAGE}?device=tablet`,
        ])
      })

      test('the report title names the tablet', async ({ page }) => {
        await page.goto('/report?device=tablet')
        await settle(page)
        await expect(page.locator('.report-page__title')).toHaveText('Your tablet health report')
      })
    })
  }
})

/* M3 Task 1 e2e: the breadcrumb separator belongs to the position crumb, so
   a page with no position (extra, or hidden in this profile) shows exactly
   one chevron and a flow page shows two. */
test.describe('breadcrumb chevrons (M3)', () => {
  test('an extra module shows no dangling chevron', async ({ page }) => {
    await page.goto('/test/gamepad')
    await settle(page)
    await expect(page.locator('.tp-head__crumbs > .tp-head__crumb-sep')).toHaveCount(1)
    await expect(page.locator('.tp-head__crumb-current')).toHaveCount(0)
  })

  test('a module hidden on a phone shows no dangling chevron', async ({ page }) => {
    await page.goto('/test/keyboard?device=phone')
    await settle(page)
    await expect(page.locator('[data-testid="hidden-module-note"]')).toBeVisible()
    await expect(page.locator('.tp-head__crumbs > .tp-head__crumb-sep')).toHaveCount(1)
    await expect(page.locator('.tp-head__crumb-current')).toHaveCount(0)
  })

  test('a flow module keeps both chevrons', async ({ page }) => {
    await page.goto(`${FIRST_FLOW_PAGE}?device=phone`)
    await settle(page)
    await expect(page.locator('.tp-head__crumbs > .tp-head__crumb-sep')).toHaveCount(2)
    // The phone flow count is derived from the crumb itself, not hard-coded:
    // it moved 7 -> 10 -> 12 across merges (webcam swapped for camera-front,
    // camera-back and flashlight). Assert the shape that matters here — this
    // is the first test of the phone flow.
    await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test\s+1\s+of\s+\d+/)
  })
})
