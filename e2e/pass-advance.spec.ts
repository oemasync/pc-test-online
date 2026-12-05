import { test, expect, type Page } from '@playwright/test'

// U3: Pass advances the tester to the next test in the flow whether or not
// guided mode is on. Skip is the one verdict that does not advance.
//
// The keyboard module gates Pass on at least one registered key, so a run that
// lands there has to type before it can pass.
async function passCurrentModule(page: Page): Promise<void> {
  const here = new URL(page.url()).pathname
  if (here === '/test/keyboard') {
    await expect(page.locator('[data-testid="keyboard-surface"]')).toHaveAttribute(
      'data-ready',
      'true',
    )
    await page.locator('[data-testid="keyboard-surface"]').press('KeyA')
    await expect(page.getByTestId('key-KeyA')).toBeVisible()
  }
  await page.getByRole('button', { name: 'Pass' }).click()
}

test('Pass advances to the next test with guided mode off', async ({ page }) => {
  await page.goto('/test/keyboard')
  await expect(page.locator('[data-testid="keyboard-surface"]')).toHaveAttribute(
    'data-ready',
    'true',
  )
  await expect(page.locator('.tp-head__guided')).toHaveCount(0)

  await passCurrentModule(page)

  // The observable end state: the URL moved to the next module in rail order,
  // which after keyboard is mouse (U4 moved gamepad out of the flow).
  await expect(page).toHaveURL(/\/test\/mouse$/)
  // Focus follows the h1 the router swaps in, announced once.
  await expect(page.locator('h1')).toBeFocused()
})

test('Pass on the last test in the flow goes to the report', async ({ page }) => {
  // benchmark is last in rail order (performance, order 70). Its Pass is gated on
  // a completed run, so drive the real run rather than clicking a disabled button.
  await page.goto('/test/benchmark')
  await page.getByRole('button', { name: 'Run benchmark' }).click()
  await expect(page.getByRole('button', { name: 'Pass' })).toBeEnabled({ timeout: 120_000 })
  await page.getByRole('button', { name: 'Pass' }).click()
  await expect(page).toHaveURL(/\/report$/)
})

test('Skip does not advance', async ({ page }) => {
  await page.goto('/test/keyboard')
  await expect(page.locator('[data-testid="keyboard-surface"]')).toHaveAttribute(
    'data-ready',
    'true',
  )
  await page.getByRole('button', { name: 'Skip' }).click()
  // The verdict lands and the URL never moves.
  await expect(page.locator('.tl__status')).toContainText('Skipped')
  await expect(page).toHaveURL(/\/test\/keyboard$/)
})

test('an extra is not part of the flow: no position, no prev/next', async ({ page }) => {
  await page.goto('/test/gamepad')
  // "Test N of N" is absent for an extra, and so is the prev/next pair.
  await expect(page.locator('.tp-head__crumb-current')).toHaveCount(0)
  await expect(page.locator('.tp-head__nav')).toHaveCount(0)
})