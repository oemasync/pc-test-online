import { test, expect } from '@playwright/test'

test('report score and share link', async ({ page }) => {
  await page.goto('/test/keyboard')
  // The surface is the readiness marker: its window listeners are attached.
  await expect(page.locator('[data-testid="keyboard-surface"]')).toHaveAttribute(
    'data-ready',
    'true',
  )
  await page.keyboard.press('KeyA')
  await page.getByRole('button', { name: 'Pass' }).click()

  await page.goto('/report')
  await expect(page.locator('main')).toContainText('Passed')
})

test('shared report banner', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/test/keyboard')
  // The surface is the readiness marker: its window listeners are attached.
  await expect(page.locator('[data-testid="keyboard-surface"]')).toHaveAttribute(
    'data-ready',
    'true',
  )
  await page.keyboard.press('KeyA')
  await page.getByRole('button', { name: 'Pass' }).click()

  await page.goto('/report')
  await page.getByRole('button', { name: 'Share link' }).click()
  const input = page.locator('input[readonly]')
  let url: string
  if (await input.isVisible().catch(() => false)) {
    url = await input.inputValue()
  } else {
    url = await page.evaluate(() => navigator.clipboard.readText())
  }
  await page.goto(url)
  await expect(page.locator('body')).toContainText('You are viewing a shared report')
})

test('html download', async ({ page }) => {
  await page.goto('/test/keyboard')
  // The surface is the readiness marker: its window listeners are attached.
  await expect(page.locator('[data-testid="keyboard-surface"]')).toHaveAttribute(
    'data-ready',
    'true',
  )
  await page.keyboard.press('KeyA')
  await page.getByRole('button', { name: 'Pass' }).click()
  await page.goto('/report')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download report' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.html$/)
})
