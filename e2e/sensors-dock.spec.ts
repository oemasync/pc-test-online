import { test, expect } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

/**
 * Audit round 1 #5 (corrected): the sticky verdict dock must never cover the
 * last Readings row at 390px. Main's `html:has(.tl__dock) { scroll-padding-bottom }`
 * is what reserves the dock height — this module must not re-add shared-ui
 * padding to achieve it. The readings rows render inside the module's own
 * container, so the assertion is on that last row against the dock top.
 */
test('the last readings row clears the verdict dock at 390px', async ({ page }) => {
  await page.goto('/test/sensors')

  // The module renders (no sensors in this harness: the no-sensors state and
  // its skip button are the last content on the page).
  await expect(page.getByTestId('no-sensors')).toBeVisible({ timeout: 15_000 })

  const dock = page.locator('.tl__dock')
  await expect(dock).toBeVisible()
  const dockBox = await dock.boundingBox()
  expect(dockBox, 'dock has a box').not.toBeNull()

  const lastRow = page.locator('[data-testid="no-sensors"]')
  await lastRow.scrollIntoViewIfNeeded()
  await page.waitForTimeout(250)
  const rowBox = await lastRow.boundingBox()
  expect(rowBox, 'last row has a box').not.toBeNull()

  const rowBottom = rowBox!.y + rowBox!.height
  expect(
    rowBottom,
    `last readings/no-sensors row bottom ${rowBottom} must be at or above the dock top ${dockBox!.y}`,
  ).toBeLessThanOrEqual(dockBox!.y + 1)
})
