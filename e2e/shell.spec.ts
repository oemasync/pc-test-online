import { test, expect } from '@playwright/test'

test('shell flow', async ({ page }) => {
  await page.goto('/')
  const keyboardLink = page.locator('.overview__title', { hasText: 'Keyboard Test' })
  await expect(keyboardLink).toBeVisible()

  await keyboardLink.click()
  await expect(page).toHaveURL(/\/test\/keyboard/)

  // Wait until the surface has its listeners, then read the count from the
  // Readings row (the page has no stat tiles).
  const surface = page.locator('[data-testid="keyboard-surface"]')
  await expect(surface).toHaveAttribute('data-ready', 'true')
  const counter = page
    .locator('.tl__reading', { hasText: 'Keys tested' })
    .locator('.tl__reading-value')
  const countBefore = await counter.textContent()
  await page.keyboard.press('KeyA')
  await expect(counter).not.toHaveText(countBefore ?? '')

  await page.getByRole('button', { name: 'Pass' }).click()
  await expect(page.locator('.rail .status-light--passed')).toBeVisible()

  await page.goto('/report')
  // the report shows a Passed counter cell and per-test Passed badges
  await expect(page.locator('main .counter-strip__label', { hasText: 'Passed' })).toBeVisible()

  await page.goto('/')
  const startOver = page.getByRole('button', { name: 'Start over' })
  await expect(startOver).toBeVisible({ timeout: 10000 })
  await startOver.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Start over' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.goto('/report')
  // R1 replaced the bare "No tests run yet." sentence with a real empty state
  await expect(page.locator('main').getByText('No results yet')).toBeVisible({ timeout: 10000 })
})
