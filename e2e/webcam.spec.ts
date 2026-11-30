import { test, expect } from '@playwright/test'

test('webcam live preview reports real frames and metrics', async ({ page }) => {
  const consoleErrors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })

  await page.goto('/test/webcam')

  // W1/W2/W4: before access the readings are neutral dashes, the camera select
  // names a disabled placeholder, and the snapshot control is disabled with the
  // reason in its accessible name.
  await expect(page.locator('.tl__reading', { hasText: 'Measured FPS' })).toContainText('—');
  await expect(page.getByTestId('camera-select')).toBeDisabled();
  await expect(page.getByTestId('camera-select')).toContainText('Default camera');
  const snapshot = page.getByTestId('snapshot-button');
  await expect(snapshot).toBeDisabled();
  await expect(snapshot).toHaveAttribute('aria-label', /available once the camera is running/i);

  // W3: "not available" is only claimed after access, never before it.
  await expect(page.getByText('Available after you enable the camera')).toBeVisible();
  await expect(page.getByText('Capabilities are not available in this browser.')).toHaveCount(0);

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
  await expect(page.getByTestId('snapshot-button')).toBeEnabled();
  await page.getByTestId('snapshot-button').click()
  await expect(page.getByTestId('snapshot-download')).toBeVisible()
  await expect(page.locator('.cam__thumb')).toBeVisible()
  await page.getByTestId('snapshot-discard').click()
  await expect(page.getByTestId('snapshot-download')).toHaveCount(0)

  // The fake camera is a live green pattern: the module must reach the PASS
  // suggestion and the accepted status light must be 'passed'. Accepting
  // whatever verdict the page happens to show would hide real metering bugs.
  await expect(page.locator('.tl__suggestion-text').first()).toContainText(/camera works/i, {
    timeout: 20000,
  })
  await page.getByRole('button', { name: 'Accept' }).click()
  await expect(page.locator('[data-testid="status-light-webcam"]')).toHaveAttribute(
    'data-status',
    'passed',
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