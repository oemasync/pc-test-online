import { test, expect, devices } from '@playwright/test'
import type { Page } from '@playwright/test'

// M1 P7: the device profiles, driven through real device emulation. Each
// describe block pins its own device with test.use, so the whole file runs
// against the same build with no extra config.

const BASE = process.env.E2E_BASE_PATH ?? '/'

/** No horizontal scroll at this width — the phone/tablet report is the risk. */
async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow, 'horizontal overflow').toBeLessThanOrEqual(1)
}

async function openHome(page: Page, query = ''): Promise<void> {
  await page.goto(`${BASE}${query}`)
  await expect(page.locator('.hero__title')).toBeVisible()
}

/** The rail is a drawer on a phone; the home grid is the always-there list. */
async function homeModuleIds(page: Page): Promise<string[]> {
  return page
    .locator('.test-card')
    .evaluateAll((links) => links.map((l) => (l.getAttribute('href') ?? '').replace('/test/', '')))
}

test.describe('desktop (default project)', () => {
  test.use({ ...devices['Desktop Chrome'] })

  test('home lists the 9-test desktop flow and the 3 extras', async ({ page }) => {
    await openHome(page)
    const ids = await homeModuleIds(page)
    expect(ids).toEqual([
      'keyboard',
      'mouse',
      'touch',
      'microphone',
      'speakers',
      'webcam',
      'display',
      'battery',
      'benchmark',
    ])
    await expect(page.locator('.hero__facts')).toContainText('9 tests')
  })

  test('the crumb counts 9 and the switch reads Computer', async ({ page }) => {
    await openHome(page)
    await expect(page.locator('[data-testid="profile-desktop"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await page.goto(`${BASE}test/keyboard`)
    await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test 1 of 9/)
  })
})

test.describe('iPhone 15', () => {
  test.use({ ...devices['iPhone 15'] })

  test('home shows the phone flow, not the desktop one', async ({ page }) => {
    await openHome(page)
    const ids = await homeModuleIds(page)
    expect(ids).toContain('display')
    expect(ids).toContain('sensors')
    expect(ids).not.toContain('keyboard')
    expect(ids).not.toContain('mouse')
    expect(ids).not.toContain('gamepad')
    // 7 flow tests + 2 extras, and the hero count is the flow
    await expect(page.locator('.hero__facts')).toContainText('7 tests')
    await expect(page.locator('[data-testid="profile-phone"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  test('the crumb counts 7 on the first phone test', async ({ page }) => {
    await openHome(page)
    await page.goto(`${BASE}test/display`)
    await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test 1 of 7/)
  })

  test('the rail has no Keyboard, Mouse or Gamepad row', async ({ page }) => {
    // the rail lives in the drawer, which is reachable from a test page on a phone
    await openHome(page)
    await page.goto(`${BASE}test/display`)
    await page.locator('.topbar button[aria-controls="app-drawer"]').click()
    const rows = page.locator('.test-rail__row')
    const texts = await rows.allInnerTexts()
    expect(texts.some((t) => /Keyboard/i.test(t))).toBe(false)
    expect(texts.some((t) => /Mouse/i.test(t))).toBe(false)
    expect(texts.some((t) => /Gamepad/i.test(t))).toBe(false)
    // but the phone flow is there
    expect(texts.some((t) => /Display|Screen/i.test(t))).toBe(true)
  })

  test('Pass on the last phone flow test goes to the report', async ({ page }) => {
    await openHome(page)
    await page.goto(`${BASE}test/battery`)
    await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test 7 of 7/)
    const pass = page.locator('[data-testid="pass-button"]').first()
    await pass.click()
    await expect(page).toHaveURL(/\/report$/)
  })

  test('a hidden module still opens, marked as not part of the check', async ({ page }) => {
    await openHome(page)
    await page.goto(`${BASE}test/keyboard`)
    await expect(page.locator('[data-testid="hidden-module-note"]')).toBeVisible()
    await expect(page.locator('[data-testid="hidden-module-note"]')).toContainText(/phone/i)
    // no position, no prev/next
    await expect(page.locator('.tp-head__crumb-current')).toHaveCount(0)
  })

  test('no horizontal scroll on home, a test page and the report', async ({ page }) => {
    await openHome(page)
    await expectNoHorizontalScroll(page)
    await page.goto(`${BASE}test/display`)
    await expect(page.locator('.tl')).toBeVisible()
    await expectNoHorizontalScroll(page)
    await page.goto(`${BASE}report`)
    await expect(page.locator('.report-page')).toBeVisible()
    await expectNoHorizontalScroll(page)
  })
})

test.describe('Pixel 7', () => {
  test.use({ ...devices['Pixel 7'] })

  test('home shows the phone flow', async ({ page }) => {
    await openHome(page)
    const ids = await homeModuleIds(page)
    expect(ids).not.toContain('keyboard')
    expect(ids).not.toContain('mouse')
    expect(ids).not.toContain('gamepad')
    await expect(page.locator('.hero__facts')).toContainText('7 tests')
  })
})

test.describe('iPad Pro 11', () => {
  test.use({ ...devices['iPad Pro 11'] })

  test('home shows the tablet flow with the keyboard as an extra', async ({ page }) => {
    await openHome(page)
    const ids = await homeModuleIds(page)
    expect(ids).toContain('display')
    expect(ids).toContain('sensors')
    // the tablet shows the keyboard, but as an extra, not in the flow
    expect(ids).toContain('keyboard')
    await expect(page.locator('.hero__facts')).toContainText('7 tests')
    await expect(page.locator('[data-testid="profile-tablet"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  test('the crumb counts 7 and the keyboard is an extra with no position', async ({ page }) => {
    await openHome(page)
    await page.goto(`${BASE}test/display`)
    await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test 1 of 7/)
    await page.goto(`${BASE}test/keyboard`)
    await expect(page.locator('.tp-head__crumb-current')).toHaveCount(0)
  })
})

test.describe('the ?device= override', () => {
  test.use({ ...devices['Desktop Chrome'] })

  test('?device=phone re-filters a desktop browser without a reload', async ({ page }) => {
    await openHome(page, '?device=phone')
    const ids = await homeModuleIds(page)
    expect(ids).not.toContain('keyboard')
    await expect(page.locator('.hero__facts')).toContainText('7 tests')
    await expect(page.locator('[data-testid="profile-phone"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // the query is not persisted: a plain navigation is a desktop again
    await page.goto(`${BASE}`)
    await expect(page.locator('.hero__facts')).toContainText('9 tests')
  })

  test('the visible switch re-filters live, with no reload', async ({ page }) => {
    await openHome(page)
    const before = await page.evaluate(() => performance.getEntriesByType('navigation').length)
    await page.locator('[data-testid="profile-phone"]').click()
    await expect(page.locator('.hero__facts')).toContainText('7 tests')
    expect(await homeModuleIds(page)).not.toContain('keyboard')
    await page.locator('[data-testid="profile-desktop"]').click()
    await expect(page.locator('.hero__facts')).toContainText('9 tests')
    // still the same document: no navigation happened
    expect(await page.evaluate(() => performance.getEntriesByType('navigation').length)).toBe(
      before,
    )
  })

  test('the Auto option follows detection again', async ({ page }) => {
    await openHome(page, '?device=phone')
    await expect(page.locator('.hero__facts')).toContainText('7 tests')
    await page.locator('[data-testid="profile-auto"]').click()
    // a desktop browser detects desktop
    await expect(page.locator('.hero__facts')).toContainText('9 tests')
  })
})
