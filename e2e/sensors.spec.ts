import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * Install a synthetic motion stream. Chromium drops the DeviceMotionEventInit /
 * DeviceOrientationEventInit dicts, so the payload goes on plain Events as own
 * properties — the composable reads both shapes.
 *
 * `window.__drive(x, y, rate, heading)` sets the current tilt (normalised
 * -1..1), spin rate and compass heading; a 50 ms timer keeps the stream alive,
 * because a reading ages out after the availability window.
 */
async function installMotion(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    // Chromium on localhost exposes requestPermission and refuses it without a
    // granted permission, which would strand the page in the denied state. The
    // stream below is synthetic, so the ask is stubbed to grant.
    const grant = (): Promise<'granted'> => Promise.resolve('granted')
    w.DeviceOrientationEvent = Object.assign(class {}, { requestPermission: grant })
    w.DeviceMotionEvent = Object.assign(class {}, { requestPermission: grant })
    let x = 0
    let y = 0
    let rate = 0
    let heading = 0
    w.__drive = (nx: number, ny: number, nr: number, nh: number): void => {
      x = nx
      y = ny
      rate = nr
      heading = nh
    }
    window.setInterval(() => {
      const o = new Event('deviceorientation') as unknown as Record<string, unknown>
      o.beta = y * 30
      o.gamma = x * 30
      o.alpha = heading
      window.dispatchEvent(o as unknown as Event)
      const m = new Event('devicemotion') as unknown as Record<string, unknown>
      m.rotationRate = { alpha: rate, beta: 0, gamma: 0 }
      window.dispatchEvent(m as unknown as Event)
    }, 50)
  })
}

type Drive = (x: number, y: number, rate: number, heading: number) => void

async function drive(
  page: Page,
  x: number,
  y: number,
  rate: number,
  heading: number,
): Promise<void> {
  await page.evaluate(
    ([nx, ny, nr, nh]) => (window as unknown as { __drive: Drive }).__drive(nx, ny, nr, nh),
    [x, y, rate, heading],
  )
}

/** The five target centres, in the order the tray renders them. */
const TARGETS: Array<[number, number]> = [
  [-0.75, -0.75],
  [0.75, -0.75],
  [-0.75, 0.75],
  [0.75, 0.75],
  [0, 0],
]

// Pixel 7 in Playwright is a viewport + UA + touch, with no browser change, so
// it is set per file rather than through `test.use(devices[...])` (that spread
// carries `defaultBrowserType`, which forces a new worker and is rejected
// inside a describe group).
test.use({
  viewport: { width: 412, height: 915 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2.625,
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
})

test('tilt, spin and compass drive the play to a pass', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })

  await installMotion(page)
  await page.goto('/test/sensors')

  // S1: the first screen is the ask, and nothing is gated behind it.
  await expect(page.getByTestId('motion-gate')).toBeVisible()
  await expect(page.getByTestId('allow-motion')).toBeEnabled()
  await page.getByTestId('allow-motion').click()

  // S2: the tray appears and the ball starts centred.
  await expect(page.getByTestId('tilt-tray')).toBeVisible()
  await expect(page.getByTestId('tray-ball')).toBeVisible()

  // Drive the ball to every target. The ball eases toward each sample, so a
  // target is held for ~1.2 s (24 frames at 50 ms) before moving on.
  for (const [x, y] of TARGETS) {
    await drive(page, x, y, 0, 0)
    await page.waitForTimeout(1200)
  }

  for (const key of ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'centre']) {
    await expect(page.getByTestId(`target-${key}`)).toHaveClass(/tray__target--lit/)
  }

  // S2: the gyroscope spin. rotationRate.alpha is integrated over elapsed
  // time, so hold a rate for long enough to complete the turn.
  await drive(page, 0, 0, 360, 0)
  await expect
    .poll(() => page.locator('.kit-ring').getAttribute('aria-valuenow'), { timeout: 15_000 })
    .toBe('100')

  // S3: the compass heading is live (alpha 90 is west, so 270).
  await drive(page, 0, 0, 0, 90)
  await expect(page.getByTestId('compass-heading')).toContainText('270')

  // S4: the pass unlocks with the evidence. The status light lives on the
  // overview, so the accepted verdict is read back from the dock and the store.
  await expect(page.locator('.tl__suggestion-text')).toContainText('Motion sensors respond')
  await expect(page.getByTestId('pass-button')).toBeEnabled()
  await page.getByTestId('pass-button').click()
  await expect(page.locator('.tl__suggestion--pass')).toHaveCount(0)

  expect(errors).toEqual([])
})
