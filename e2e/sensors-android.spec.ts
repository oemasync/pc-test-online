import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * Pixel 7 (Android): the browser needs no permission prompt, so the play must
 * start on load with no gate and no tap. Nothing here stubs
 * requestPermission — that is the point of the test.
 *
 * Chromium drops the DeviceOrientationEventInit / DeviceMotionEventInit dicts,
 * so the synthetic payload goes on plain Events as own properties, which is
 * the shape the composable also accepts. `absolute: true` is what makes the
 * orientation event a compass source.
 */
async function installMotion(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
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
      o.absolute = true
      window.dispatchEvent(o as unknown as Event)
      const m = new Event('devicemotion') as unknown as Record<string, unknown>
      m.rotationRate = { alpha: rate, beta: 0, gamma: 0 }
      m.beta = 0
      m.gamma = 0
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

test('Android starts straight into the play and reaches a pass', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })

  await installMotion(page)
  await page.goto('/test/sensors')

  // Item 3: no gate on Android — the tray is there on load.
  await expect(page.getByTestId('tilt-tray')).toBeVisible()
  await expect(page.getByTestId('motion-gate')).toHaveCount(0)
  await expect(page.getByTestId('tray-ball')).toBeVisible()

  // The ball eases toward each sample, so a target is held ~1.2 s (24 frames
  // at 50 ms) before moving on.
  for (const [x, y] of TARGETS) {
    await drive(page, x, y, 0, 0)
    await page.waitForTimeout(1200)
  }
  for (const key of ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'centre']) {
    await expect(page.getByTestId(`target-${key}`)).toHaveClass(/tray__target--lit/)
  }

  // The spin: a rate held in one direction, with the phone flat.
  await drive(page, 0, 0, 360, 0)
  await expect
    .poll(() => page.locator('.kit-ring').getAttribute('aria-valuenow'), { timeout: 15_000 })
    .toBe('100')

  // The compass reads from the absolute stream.
  await drive(page, 0, 0, 0, 90)
  await expect(page.getByTestId('compass-heading')).toContainText('90')
  await expect(page.getByTestId('compass-moved')).toBeVisible()

  await expect(page.locator('.tl__suggestion-text')).toContainText('Motion sensors respond')
  await expect(page.getByTestId('pass-button')).toBeEnabled()
  await page.getByTestId('pass-button').click()
  await expect(page.locator('.tl__suggestion--pass')).toHaveCount(0)

  expect(errors).toEqual([])
})
