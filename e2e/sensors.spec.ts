import { test, expect } from '@playwright/test'

test('sensors shows the no-sensors empty state on a sensorless browser', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  await page.goto('/test/sensors')
  await expect(page.getByTestId('no-sensors')).toBeVisible({ timeout: 5000 })
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible()

  expect(errors).toEqual([])
})

test('sensors device motion activates the visuals, metrics and suggestion', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  await page.goto('/test/sensors')
  await expect(page.locator('.device__phone')).toBeVisible({ timeout: 5000 })

  // Drive real motion readings: gravity within the 9.3–10.3 spec band.
  await page.evaluate(() => {
    for (let i = 0; i < 20; i += 1) {
      window.dispatchEvent(
        new DeviceMotionEvent('devicemotion', {
          accelerationIncludingGravity: { x: 0.2, y: 0.1, z: 9.79 },
          interval: 16,
        }),
      )
      window.dispatchEvent(
        new DeviceOrientationEvent('deviceorientation', {
          alpha: 12,
          beta: 4,
          gamma: -3,
        }),
      )
    }
  })

  await expect(page.getByTestId('no-sensors')).toBeHidden({ timeout: 5000 })

  // Metric tiles reflect the live gravity reading.
  await expect(page.locator('.kit-metric__number').filter({ hasText: '9.79' })).toBeVisible()

  // Suggestion offers a one-click pass.
  await expect(page.getByText('Motion sensors respond')).toBeVisible({ timeout: 5000 })

  expect(errors).toEqual([])
})