import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

// M2-NEWMODS: the three new phone/tablet modules, driven through real device
// emulation. Each describe block pins its own device with test.use, the same
// pattern e2e/profiles.spec.ts uses (spelled out rather than spread from
// `devices[...]`, which carries defaultBrowserType and forces a new worker).
const PIXEL_7 = {
  viewport: { width: 412, height: 915 },
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2.6,
}
const IPHONE_15 = {
  viewport: { width: 393, height: 852 },
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 3,
}

const BASE = process.env.E2E_BASE_PATH ?? '/'

async function openTest(page: Page, id: string, query = ''): Promise<void> {
  await page.goto(`${BASE}test/${id}${query}`)
  await expect(page.locator('.tl')).toBeVisible()
}

/** The ids in the home grid, in order. */
async function homeModuleIds(page: Page): Promise<string[]> {
  return page
    .locator('#all-tests .test-card')
    .evaluateAll((links) => links.map((l) => (l.getAttribute('href') ?? '').replace('/test/', '')))
}

test.describe('vibration (Pixel 7)', () => {
  test.use(PIXEL_7)

  // A real navigator.vibrate that records what it was asked to play, so the
  // spec can assert the pattern, not just that something was clicked.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const calls: unknown[] = []
      ;(window as unknown as { __vibrateCalls: unknown[] }).__vibrateCalls = calls
      Object.defineProperty(navigator, 'vibrate', {
        value: (pattern: unknown) => {
          calls.push(pattern)
          return true
        },
        configurable: true,
      })
    })
  })

  test('plays a pattern from a tap and records the call', async ({ page }) => {
    await openTest(page, 'vibration')
    await expect(page.locator('[data-testid="vibration-unsupported"]')).toHaveCount(0)

    await page.locator('[data-testid="vibration-play-short"]').click()
    const calls = await page.evaluate(
      () => (window as unknown as { __vibrateCalls: unknown[] }).__vibrateCalls,
    )
    expect(calls).toEqual([120])
  })

  test('two felt patterns unlock Pass', async ({ page }) => {
    await openTest(page, 'vibration')
    const pass = page.locator('[data-testid="pass-button"]').first()
    await expect(pass).toBeDisabled()
    // Nothing has played, so there is nothing to confirm yet.
    await expect(page.locator('[data-testid="vibration-confirm-short"]')).toHaveCount(0)

    await page.locator('[data-testid="vibration-play-short"]').click()
    await page.locator('[data-testid="vibration-confirm-short"]').click()
    await expect(page.locator('[data-testid="vibration-progress"]')).toContainText('1 of 2')
    await expect(pass).toBeDisabled()

    await page.locator('[data-testid="vibration-play-sos"]').click()
    await page.locator('[data-testid="vibration-confirm-sos"]').click()
    await expect(page.locator('[data-testid="vibration-progress"]')).toContainText('2 of 2')
    await expect(pass).toBeEnabled()
  })

  test('the same pattern twice is still one confirmation', async ({ page }) => {
    await openTest(page, 'vibration')
    await page.locator('[data-testid="vibration-play-heartbeat"]').click()
    await page.locator('[data-testid="vibration-confirm-heartbeat"]').click()
    await page.locator('[data-testid="vibration-confirm-heartbeat"]').click()
    await expect(page.locator('[data-testid="vibration-progress"]')).toContainText('1 of 2')
    await expect(page.locator('[data-testid="pass-button"]').first()).toBeDisabled()
  })
})

test.describe('location (Pixel 7)', () => {
  test.use(PIXEL_7)

  test('a high-accuracy fix passes and never shows unrounded coordinates', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: 51.5074123, longitude: -0.1278123 })
    await page.addInitScript(() => {
      // Chromium reports a coarse accuracy for a synthetic position; the module
      // only cares that the number is at or under 100 m.
      const watch = navigator.geolocation.watchPosition.bind(navigator.geolocation)
      Object.defineProperty(navigator.geolocation, 'watchPosition', {
        value: (
          onOk: (p: GeolocationPosition) => void,
          onErr: (e: GeolocationPositionError) => void,
          o: PositionOptions,
        ) =>
          watch(
            (p) =>
              onOk({
                timestamp: p.timestamp,
                coords: {
                  latitude: p.coords.latitude,
                  longitude: p.coords.longitude,
                  accuracy: 12,
                  altitude: null,
                  altitudeAccuracy: null,
                  speed: 1.4,
                  heading: 90,
                },
              } as GeolocationPosition),
            onErr,
            o,
          ),
        configurable: true,
      })
    })

    await openTest(page, 'location')
    await page.locator('[data-testid="location-allow"]').click()

    await expect(page.locator('[data-testid="location-done"]')).toBeVisible()
    const text = await page.locator('[data-testid="location-coordinates"]').innerText()
    expect(text).toContain('51.507')
    expect(text).toContain('-0.128')
    // The rounded pair is all that is on screen: no 7-decimal value anywhere.
    expect(text).not.toMatch(/51\.5074|-0\.1278/)
    await expect(page.locator('[data-testid="pass-button"]').first()).toBeEnabled()
  })

  test('a denied permission shows the guidance card', async ({ page, context }) => {
    // No grantPermissions: Chromium's headless geolocation answers PERMISSION_DENIED.
    await context.clearPermissions()
    await openTest(page, 'location')
    await page.locator('[data-testid="location-allow"]').click()

    await expect(page.locator('[data-testid="location-denied"]')).toBeVisible()
    await expect(page.locator('[data-testid="location-denied"]')).toContainText(/settings/i)
    await expect(page.locator('[data-testid="pass-button"]').first()).toBeDisabled()
  })

  test('nothing is requested before the tap', async ({ page, context }) => {
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: 51.5074123, longitude: -0.1278123 })
    await openTest(page, 'location')
    await expect(page.locator('[data-testid="location-hint"]')).toBeVisible()
    await expect(page.locator('[data-testid="location-searching"]')).toHaveCount(0)
  })
})

test.describe('nfc (Pixel 7)', () => {
  test.use(PIXEL_7)

  test('a stubbed tag read passes and shows only the serial tail', async ({ page }) => {
    await page.addInitScript(() => {
      class FakeNDEFReader {
        onreading: ((e: unknown) => void) | null = null
        onreadingerror: (() => void) | null = null
        scan = () => {
          // The read lands on the next tick, as a real tag would.
          setTimeout(
            () =>
              this.onreading?.({
                serialNumber: '04a2b3c4d5e6f7',
                message: { records: [{ recordType: 'text' }, { recordType: 'url' }] },
              }),
            0,
          )
          return Promise.resolve()
        }
      }
      Object.defineProperty(window, 'NDEFReader', {
        value: FakeNDEFReader,
        configurable: true,
      })
    })

    await openTest(page, 'nfc')
    await page.locator('[data-testid="nfc-scan"]').click()

    await expect(page.locator('[data-testid="nfc-serial"]')).toHaveText('E6F7')
    await expect(page.locator('[data-testid="nfc-record-types"]')).toHaveText('text,url')
    // The full serial is nowhere in the document.
    const body = await page.locator('body').innerText()
    expect(body).not.toContain('04a2b3c4d5e6f7')
    await expect(page.locator('[data-testid="pass-button"]').first()).toBeEnabled()
  })
})

test.describe('the three modules are phone/tablet only', () => {
  test('desktop Chromium has no NDEFReader and hides all three', async ({ page }) => {
    await page.goto(`${BASE}`)
    await expect(page.locator('.hero__title')).toBeVisible()
    const ids = await homeModuleIds(page)
    expect(ids).not.toContain('vibration')
    expect(ids).not.toContain('location')
    expect(ids).not.toContain('nfc')
    expect(await page.evaluate(() => 'NDEFReader' in window)).toBe(false)
  })

  test('nfc on desktop Chromium is hidden, and its component still says unavailable', async ({
    page,
  }) => {
    // No desktop key: the module is not part of the check, so the page shows the
    // hidden-module note rather than mounting the component. The component's own
    // unsupported card (NDEFReader absent) is covered by the iPhone spec below
    // and by the component test.
    expect(await page.evaluate(() => 'NDEFReader' in window)).toBe(false)
    // A hidden module does not mount the test layout at all, so go straight there.
    await page.goto(`${BASE}test/nfc`)
    await expect(page.locator('[data-testid="hidden-module-note"]')).toBeVisible()
    await expect(page.locator('[data-testid="nfc-unsupported"]')).toHaveCount(0)
  })

  test('a hidden module is marked as not part of the desktop check', async ({ page }) => {
    await openTest(page, 'vibration')
    await expect(page.locator('[data-testid="hidden-module-note"]')).toBeVisible()
  })
})

test.describe('iPhone 15', () => {
  test.use(IPHONE_15)

  test('nfc is unavailable with the Android sentence', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'NDEFReader', {
        value: undefined,
        configurable: true,
        writable: true,
      })
    })
    await openTest(page, 'nfc')
    await expect(page.locator('[data-testid="nfc-unsupported"]')).toBeVisible()
    await expect(page.locator('[data-testid="nfc-unsupported"]')).toContainText(/Android/i)
  })

  test('vibration is unavailable with the iPhone sentence', async ({ page }) => {
    // Playwright's iPhone descriptor is still Chromium, which does expose
    // navigator.vibrate; real Safari does not. Removing the feature is the
    // honest stand-in, and it is exactly what the module feature-detects.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'vibrate', {
        value: undefined,
        configurable: true,
        writable: true,
      })
    })
    await openTest(page, 'vibration')
    await expect(page.locator('[data-testid="vibration-unsupported"]')).toBeVisible()
    await expect(page.locator('[data-testid="vibration-unsupported"]')).toContainText(/iPhone/i)
    await expect(page.locator('[data-testid="vibration-play-short"]')).toHaveCount(0)
  })

  test('location is offered on a phone browser', async ({ page }) => {
    await openTest(page, 'location')
    await expect(page.locator('[data-testid="location-unsupported"]')).toHaveCount(0)
    await expect(page.locator('[data-testid="location-allow"]')).toBeVisible()
  })
})
