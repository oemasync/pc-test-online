import { test, expect } from '@playwright/test'

test('sensors shows the no-sensors empty state on a sensorless browser', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  await page.goto('/test/sensors')
  await expect(page.getByTestId('no-sensors')).toBeVisible()
  // The empty state carries its own primary Skip; the dock's ghost Skip is
  // still present, so the locator has to name which one it means.
  await expect(page.getByTestId('no-sensors-skip')).toBeVisible()

  expect(errors).toEqual([])
})

// N1 + N2 + N4: before the user is asked, the badges read "Not requested" in a
// neutral tone, Readings say the same thing, and no enable button is offered.
test('sensors availability is neutral and consistent before any prompt', async ({ page }) => {
  await page.goto('/test/sensors')
  await expect(page.getByTestId('no-sensors')).toBeVisible()

  const motion = page.getByTestId('sensor-status-deviceMotion')
  await expect(motion).toContainText('Not requested')
  await expect(motion.locator('.kit-badge--danger')).toHaveCount(0)

  // Readings uses the same words as the badge.
  const motionRow = page.locator('.tl__reading').filter({ hasText: /^Motion/ })
  await expect(motionRow).toContainText('Not requested')

  // N4: no "Enable motion sensors" next to "no sensors detected".
  await expect(page.getByTestId('permission-button')).toHaveCount(0)
  // N4: the live visualisation is not rendered under the empty state.
  await expect(page.locator('.device__phone')).toHaveCount(0)
  await expect(page.locator('.chart')).toHaveCount(0)
})

// N3: the aside card is titled "Screen orientation" and each value appears once.
test('sensors screen orientation card is titled and shows each value once', async ({ page }) => {
  await page.goto('/test/sensors')
  await expect(page.getByTestId('no-sensors')).toBeVisible()
  const card = page.locator('.specs').first()
  await expect(card).toContainText('Screen orientation')
  await expect(card.locator('dt')).toHaveText(['Type', 'Angle', 'Pitch', 'Roll', 'Alpha'])
  // The stage no longer repeats the screen type, so it appears once on the page.
  await expect(page.getByText('landscape-primary')).toHaveCount(1)
})

test('sensors device motion activates the visuals, metrics and suggestion', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  await page.goto('/test/sensors')
  await expect(page.locator('.device__phone')).toBeVisible()

  // Drive real motion readings: gravity within the 9.3–10.3 spec band.
  // This Chromium build drops the DeviceMotionEventInit / DeviceOrientationEventInit
  // dicts (the constructed events carry empty members), so the values are defined
  // on plain Events instead. The stream is kept alive: a reading ages out after
  // the 1 s window, and the module must not fall back to "no sensors" while the
  // device is merely still.
  await page.evaluate(() => {
    const motion = (): Event => {
      const ev = new Event('devicemotion')
      Object.defineProperty(ev, 'accelerationIncludingGravity', {
        value: { x: 0.2, y: 0.1, z: 9.79 },
      })
      Object.defineProperty(ev, 'interval', { value: 16 })
      return ev
    }
    const orientation = (): Event => {
      const ev = new Event('deviceorientation')
      Object.defineProperty(ev, 'alpha', { value: 12 })
      Object.defineProperty(ev, 'beta', { value: 4 })
      Object.defineProperty(ev, 'gamma', { value: -3 })
      return ev
    }
    for (let i = 0; i < 20; i += 1) {
      window.dispatchEvent(motion())
      window.dispatchEvent(orientation())
    }
    window.setInterval(() => {
      window.dispatchEvent(motion())
      window.dispatchEvent(orientation())
    }, 100)
  })

  await expect(page.getByTestId('no-sensors')).toBeHidden()

  // Metric tiles reflect the live gravity reading (Readings list in TestLayout).
  await expect(
    page
      .locator('.tl__reading')
      .filter({ hasText: /Gravity/i })
      .locator('.tl__reading-value')
      .filter({ hasText: '9.79' }),
  ).toBeVisible()

  // N5: the axis legend is rendered once per chart, in the header.
  await expect(page.locator('.chart__legend')).toHaveCount(2)
  // N6: the level figure is labelled.
  await expect(page.locator('.level__value')).toContainText('Tilt')

  // Suggestion offers a one-click pass. The sentence also exists in the live
  // region that announces the same verdict, so the locator has to name the
  // suggestion element rather than the text.
  await expect(
    page.locator('.tl__suggestion-text').filter({ hasText: 'Motion sensors respond' }),
  ).toBeVisible()

  expect(errors).toEqual([])
})
