import { test, expect } from '@playwright/test'

// iPhone 15 in Playwright is a viewport + UA + touch, so it is set per file
// rather than through `test.use(devices[...])` (that spread carries
// `defaultBrowserType`, which forces a new worker and is rejected inside a
// describe group).
test.use({
  viewport: { width: 393, height: 852 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 3,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
})

test('a refused permission shows the denied state', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    const deny = (): Promise<'denied'> => Promise.resolve('denied')
    class FakeOrientationEvent {
      static requestPermission = deny
    }
    class FakeMotionEvent {
      static requestPermission = deny
    }
    w.DeviceOrientationEvent = FakeOrientationEvent
    w.DeviceMotionEvent = FakeMotionEvent
  })

  await page.goto('/test/sensors')
  await page.getByTestId('allow-motion').click()

  await expect(page.getByTestId('motion-denied')).toBeVisible()
  await expect(page.getByTestId('motion-denied')).toContainText('Motion access is blocked')
  // A denial never renders the play behind it.
  await expect(page.getByTestId('tilt-tray')).toHaveCount(0)
  // And it offers no verdict to accept.
  await expect(page.locator('.tl__suggestion--pass')).toHaveCount(0)
})
