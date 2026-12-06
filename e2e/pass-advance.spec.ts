import { test, expect } from '@playwright/test'

// V1: every verdict advances to the next test in rail order whether or not
// guided mode is on — Pass, Fail (after the note panel is confirmed) and Skip
// all move the tester on. The last-test-goes-to-the-report arm is covered by
// src/ui/TestLayout.test.ts, which can drive the final module without running
// the benchmark for real.

test('Pass advances to the next test with guided mode off', async ({ page }) => {
  await page.goto('/test/keyboard')
  await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test\s+1\s+of\s+\d+/)

  // The keyboard module arms Pass once a key has been seen. Wait for the
  // surface to be mounted first: a key pressed during hydration is lost, and
  // on a loaded runner that reads as a permanently disabled Pass.
  await expect(page.getByTestId('keyboard-surface')).toBeVisible()
  await expect
    .poll(
      async () => {
        await page.keyboard.press('a')
        return page.getByTestId('pass-button').isEnabled()
      },
      { timeout: 15_000 },
    )
    .toBe(true)
  await page.getByTestId('pass-button').click()

  await expect(page).toHaveURL(/\/test\/mouse/)
  await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test\s+2\s+of\s+\d+/)
})

test('the last test in the flow has no next step', async ({ page }) => {
  await page.goto('/test/benchmark')
  // Count-agnostic: benchmark is the last flow test, whatever the flow length is.
  await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test\s+(\d+)\s+of\s+\1/)
  // The nav still renders (there is a Previous), but no Next arrow.
  await expect(page.locator('.tp-head__nav')).toHaveCount(1)
  await expect(page.getByRole('link', { name: /next/i })).toHaveCount(0)
})

test('Skip advances to the next test', async ({ page }) => {
  await page.goto('/test/keyboard')
  await page.getByTestId('skip-button').click()
  await expect(page).toHaveURL(/\/test\/mouse/)
  await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test\s+2\s+of\s+\d+/)
})

test('Fail advances to the next test', async ({ page }) => {
  await page.goto('/test/keyboard')
  await page.getByTestId('fail-button').click()
  await expect(page.getByTestId('fail-panel')).toBeVisible()
  await page.getByTestId('fail-confirm-button').click()
  await expect(page).toHaveURL(/\/test\/mouse/)
  await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test\s+2\s+of\s+\d+/)
})

test('an extra is not part of the flow: no position, no prev/next', async ({ page }) => {
  await page.goto('/test/gamepad')
  await expect(page.locator('.tp-head__crumb-current')).toHaveCount(0)
  await expect(page.locator('.tp-head__nav')).toHaveCount(0)
})
