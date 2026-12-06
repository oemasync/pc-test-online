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

test('desktop: webcam toolbar, preset and snapshot still work', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/test/webcam')
  await page.getByTestId('allow-camera-button').click()
  await expect(page.locator('video')).toBeVisible({ timeout: 20000 })

  // The desktop toolbar toggles are present and operable.
  await expect(page.getByTestId('mirror-toggle')).toBeVisible()
  await expect(page.getByTestId('grid-toggle')).toBeVisible()
  await expect(page.getByTestId('peaking-toggle')).toBeVisible()
  await expect(page.getByTestId('fullscreen-button')).toBeVisible()
  await page.getByTestId('grid-toggle').click()
  await expect(page.getByTestId('grid-toggle')).toHaveAttribute('aria-pressed', 'true')

  // The resolution preset segmented control is present.
  await expect(page.locator('.kit-segmented')).toBeVisible()

  // The snapshot lands in the desktop aside with Download/Discard.
  await page.getByTestId('snapshot-button').click()
  await expect(page.getByTestId('snapshot-download')).toBeVisible({ timeout: 10000 })
  await expect(page.getByTestId('snapshot-discard')).toBeVisible()
  await page.getByTestId('snapshot-discard').click()
  await expect(page.getByTestId('snapshot-download')).toHaveCount(0)
})
