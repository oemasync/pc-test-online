import { test, expect } from '@playwright/test'

/**
 * Item 3, desktop: a machine with no motion sensors must be told so, not left
 * waiting. No events are dispatched and no permission is stubbed, so the
 * no-sensors window is the only thing that can end the wait.
 */
test('desktop with no motion sensors says so instead of waiting', async ({ page }) => {
  await page.goto('/test/sensors')

  // No gate on desktop, and nothing to play with yet.
  await expect(page.getByTestId('motion-gate')).toHaveCount(0)

  // Within the window the stage states the outcome and offers a way out.
  await expect(page.getByTestId('no-sensors')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId('no-sensors')).toContainText('No motion sensors detected')
  await expect(page.getByTestId('skip-sensors')).toBeVisible()

  // It never offers a pass it cannot back.
  await expect(page.locator('.tl__suggestion--pass')).toHaveCount(0)

  // Skipping records a skip, not a failure.
  await page.getByTestId('skip-sensors').click()
  await expect(page.locator('.tl__suggestion--fail')).toHaveCount(0)
})
