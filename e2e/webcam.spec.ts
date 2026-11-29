import { test, expect } from '@playwright/test'

test('webcam live preview reports real frames and metrics', async ({ page }) => {
  const consoleErrors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })

  await page.goto('/test/webcam')

  // Access is requested from the click, never on mount.
  await page.getByTestId('allow-camera-button').click()

  const video = page.locator('video')
  await expect(video).toBeVisible()
  await expect
    .poll(async () => video.evaluate((element) => element.videoWidth > 0 && element.srcObject !== null))
    .toBeTruthy()

  // The live badge shows the granted geometry.
  await expect(page.locator('.cam__res')).toContainText(/\d+×\d+/)
  await expect(page.locator('.cam__hud')).toContainText('Live')

  // Measured FPS is a real number in the readings panel.
  const fps = page.getByText('Measured FPS', { exact: true }).first()
  await expect(fps).toBeVisible()
  const fpsValue = page.locator('.tl__reading', { hasText: 'Measured FPS' }).locator('.tl__reading-value')
  await expect.poll(async () => Number.parseFloat((await fpsValue.textContent()) ?? '0')).toBeGreaterThan(0)

  // The brightness meter is driven by the fake camera's frames.
  const brightness = page.locator('.tl__reading', { hasText: 'Brightness' }).locator('.tl__reading-value')
  await expect.poll(async () => Number.parseFloat((await brightness.textContent()) ?? '0')).toBeGreaterThan(0)

  // Overlay toggles are real buttons with pressed state.
  const mirror = page.getByTestId('mirror-toggle')
  await expect(mirror).toHaveAttribute('aria-pressed', 'false')
  await mirror.click()
  await expect(mirror).toHaveAttribute('aria-pressed', 'true')
  await mirror.click()

  const grid = page.getByTestId('grid-toggle')
  await grid.click()
  await expect(page.locator('.cam__grid')).toBeVisible()
  await grid.click()

  // Snapshot produces a downloadable thumbnail.
  await page.getByTestId('snapshot-button').click()
  await expect(page.getByTestId('snapshot-download')).toBeVisible()
  await expect(page.locator('.cam__thumb')).toBeVisible()
  await page.getByTestId('snapshot-discard').click()
  await expect(page.getByTestId('snapshot-download')).toHaveCount(0)

  // Accepting the suggestion records the verdict the module actually reached.
  // Under parallel load the fake camera can fall below 15 fps, so the honest
  // assertion is that the status matches the verdict, not that it is a pass.
  const verdictText = await page.locator('.tl__suggestion-text').first().textContent()
  expect(verdictText).not.toBeNull()
  const expected = /camera works/i.test(verdictText ?? '') ? 'passed' : 'failed'
  await page.getByRole('button', { name: 'Accept' }).click()
  await expect(page.locator('[data-testid="status-light-webcam"]')).toHaveAttribute(
    'data-status',
    expected,
  )

  expect(consoleErrors).toEqual([])
})

test('webcam explains a denied permission and offers a retry', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: () => Promise.reject(Object.assign(new Error('denied'), { name: 'NotAllowedError' })),
        enumerateDevices: () => Promise.resolve([]),
        addEventListener: () => {},
        removeEventListener: () => {},
      },
    })
  })
  await page.goto('/test/webcam')
  await page.getByTestId('allow-camera-button').click()
  await expect(page.getByText('Permission denied.', { exact: false })).toBeVisible()
  await expect(page.getByTestId('retry-camera-button')).toBeVisible()
})