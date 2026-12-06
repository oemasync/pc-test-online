import { test, expect } from '@playwright/test'

// M2-C4: on desktop the modules are the same ids as before this lane.
// `webcam` is unchanged and present; the phone modules are absent.

test('desktop: webcam is present and the phone camera modules are absent', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')

  await expect(page.locator('.test-card', { hasText: 'Webcam' }).first()).toBeVisible()
  // The phone-only modules do not render on desktop.
  await expect(page.locator('.test-card', { hasText: 'Front camera' })).toHaveCount(0)
  await expect(page.locator('.test-card', { hasText: 'Back camera' })).toHaveCount(0)
  await expect(page.locator('.test-card', { hasText: 'Flashlight' })).toHaveCount(0)
  // The desktop extras section renders (gamepad, system, sensors).
  await expect(page.locator('#extras .section-title')).toBeVisible()
})

test('desktop: webcam test still renders its prompt and readings', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/test/webcam')
  await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test\s+6\s+of\s+9/)
  await page.getByTestId('allow-camera-button').click()
  await expect(page.locator('video')).toBeVisible()
  // The desktop readings tiles are present (the phone prompt is not).
  await expect(page.getByText('Measured FPS')).toBeVisible({ timeout: 20000 })
  await expect(page.locator('.cam__prompt')).toHaveCount(0)
})
