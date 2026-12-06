import { test, expect, devices } from '@playwright/test'

// M2-C4: the phone camera modules run on Pixel 7 with Chromium's fake media.
// The fake camera always resolves, so the preview appears and Pass enables.

test.use({ ...devices['Pixel 7'] })

test('camera-front shows a live preview and enables Pass', async ({ page }) => {
  const consoleErrors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text())
  })
  await page.goto('/test/camera-front')
  await expect(page.getByRole('heading', { name: 'Front camera', exact: true })).toBeVisible()

  // Access is requested from the tap, never on load.
  await page.getByTestId('allow-camera-button').click()

  const video = page.locator('video')
  await expect(video).toBeVisible()
  await expect
    .poll(async () =>
      video.evaluate(
        (el) =>
          (el as HTMLVideoElement).videoWidth > 0 && (el as HTMLVideoElement).srcObject !== null,
      ),
    )
    .toBeTruthy()

  // The front preview is mirrored by default.
  await expect(video).toHaveClass(/cam__video--mirror/)
  // The phone prompt is shown.
  await expect(page.locator('.cam__prompt')).toHaveText('Can you see yourself clearly?')

  // Pass enables once frames are measured.
  await expect(page.getByTestId('pass-button')).toBeEnabled({ timeout: 20000 })
  await page.getByTestId('pass-button').click()
  await expect(page.locator('[data-testid="status-light-camera-front"]')).toHaveAttribute(
    'data-status',
    /passed|failed/,
  )
  expect(consoleErrors).toEqual([])
})

test('camera-back shows a live preview and is not mirrored', async ({ page }) => {
  await page.goto('/test/camera-back')
  await expect(page.getByRole('heading', { name: 'Back camera', exact: true })).toBeVisible()
  await page.getByTestId('allow-camera-button').click()

  const video = page.locator('video')
  await expect(video).toBeVisible()
  await expect
    .poll(async () => video.evaluate((el) => (el as HTMLVideoElement).videoWidth > 0))
    .toBeTruthy()

  await expect(video).not.toHaveClass(/cam__video--mirror/)
  await expect(page.locator('.cam__prompt')).toHaveText(
    'Point at something across the room: is it sharp?',
  )
  await expect(page.getByTestId('pass-button')).toBeEnabled({ timeout: 20000 })
})

test('flashlight shows Unavailable when the fake track has no torch', async ({ page }) => {
  await page.goto('/test/flashlight')
  await expect(page.getByRole('heading', { name: 'Flashlight', exact: true })).toBeVisible()
  await page.getByTestId('allow-flashlight-button').click()

  // Chromium's fake camera exposes no torch capability, so the module is
  // Unavailable (an empty state), never an error.
  await expect(page.getByText("This browser can't control the flashlight")).toBeVisible({
    timeout: 20000,
  })
  await expect(page.getByTestId('torch-toggle')).toHaveCount(0)
})
