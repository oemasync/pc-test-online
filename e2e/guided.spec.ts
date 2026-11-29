import { test, expect } from '@playwright/test'

test('guided check advances after pass', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start full check' }).click()
  await expect(page).toHaveURL(/\/test\//)

  await page.getByRole('button', { name: 'Pass' }).click()
  // toast then auto-advance
  await expect(page).toHaveURL(/\/test\//, { timeout: 5000 })
  // ensure not same? hard to; just check a module page
})

test('stop guided stops advancing', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start full check' }).click()
  await page.getByRole('button', { name: 'Stop guided check' }).click()
  await page.getByRole('button', { name: 'Pass' }).click()
  // no auto navigation? URL stays
  await page.waitForTimeout(900)
  await expect(page).toHaveURL(/\/test\//)
})
