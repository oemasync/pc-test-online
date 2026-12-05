import { test, expect } from '@playwright/test'

// U3: Pass advances to the next test in rail order whether or not guided mode
// is on. Skip is the one verdict that does not advance.

test('Pass advances to the next test with guided mode off', async ({ page }) => {
  await page.goto('/test/keyboard')
  await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test\s+1\s+of\s+\d+/)

  await page.getByTestId('pass-button').click()
  await expect(page).toHaveURL(/\/test\/mouse/)
  await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test\s+2\s+of\s+\d+/)
})

test('Pass on the last test in the flow goes to the report', async ({ page }) => {
  await page.goto('/test/benchmark')
  await page.getByTestId('pass-button').click()
  await expect(page).toHaveURL(/\/report/)
})

test('Skip does not advance', async ({ page }) => {
  await page.goto('/test/keyboard')
  await page.getByTestId('skip-button').click()
  await page.waitForTimeout(900)
  await expect(page).toHaveURL(/\/test\/keyboard/)
})

test('an extra is not part of the flow: no position, no prev/next', async ({ page }) => {
  await page.goto('/test/gamepad')
  await expect(page.locator('.tp-head__crumb-current')).toHaveCount(0)
  await expect(page.locator('.tp-head__nav')).toHaveCount(0)
})