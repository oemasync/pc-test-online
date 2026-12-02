import { test, expect } from '@playwright/test'

test('guided check advances after pass', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start full check' }).click()
  await expect(page).toHaveURL(/\/test\//)

  // Read the module we are on, pass it, then wait on the observable end state:
  // the URL moving to a *different* module page (the advance timer). The dock
  // then reads "In progress" for the module we just landed on, not "Passed".
  const before = new URL(page.url()).pathname
  // P2: the keyboard module gates Pass on at least one registered key, so a
  // guided run has to type before it can pass that module.
  if (before === '/test/keyboard') {
    await expect(page.locator('[data-testid="keyboard-surface"]')).toHaveAttribute('data-ready', 'true')
    await page.locator('[data-testid="keyboard-surface"]').press('KeyA')
    await expect(page.getByTestId('key-KeyA')).toBeVisible()
  }
  await page.getByRole('button', { name: 'Pass' }).click()
  await expect(page).not.toHaveURL(new RegExp(`${before}$`))
  await expect(page.locator('.tl__status')).toBeVisible()
  expect(new URL(page.url()).pathname).not.toBe(before)
})

test('stop guided stops advancing', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start full check' }).click()
  await expect(page).toHaveURL(/\/test\//)

  const stopped = new URL(page.url()).pathname
  await page.getByRole('button', { name: 'Stop guided check' }).click()
  await page.getByRole('button', { name: 'Pass' }).click()

  // The observable end state is the verdict landing on the page we stayed on:
  // the dock reads Passed and the URL never moved. Waiting on the dock (not a
  // sleep) means a slow runner cannot pass a still-racing assertion.
  await expect(page.locator('.tl__status')).toContainText('Passed')
  await expect(page).toHaveURL(new RegExp(`${stopped}$`))
})