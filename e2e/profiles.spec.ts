import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

// M1 P7: the device profiles, driven through real device emulation. Each
// describe block pins its own device with test.use, so the whole file runs
// against the same build with no extra config.
//
// The descriptors are spelled out rather than spread from `devices[...]`: that
// object carries `defaultBrowserType`, which test.use refuses inside a describe
// group ("it forces a new worker"). The three fields that matter for profile
// detection are the user agent, the viewport and touch.
const IPHONE_15 = {
  viewport: { width: 393, height: 852 },
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 3,
}
const PIXEL_7 = {
  viewport: { width: 412, height: 915 },
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2.6,
}
const IPAD_PRO_11 = {
  viewport: { width: 834, height: 1194 },
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  hasTouch: true,
  deviceScaleFactor: 2,
}

const BASE = process.env.E2E_BASE_PATH ?? '/'

// Audit M1 r1 #10: the exact order, not just contains / not-contains. These are
// flowFor() per profile; a change in either direction must fail here.
// M2: webcam is desktop-only; camera-front (30), camera-back (35) and
// flashlight (37) join the phone/tablet flow. M2-NEWMODS adds vibration (60),
// location (70) and nfc (80). On the merged branch every profileOrder is
// distinct (battery moved to 90), so this list is the exact sequence by rank.
const PHONE_FLOW = [
  'display',
  'touch',
  'camera-front',
  'camera-back',
  'flashlight',
  'microphone',
  'speakers',
  'sensors',
  'vibration',
  'location',
  'nfc',
  'battery',
]
const TABLET_FLOW = PHONE_FLOW
const TABLET_EXTRAS = ['keyboard', 'mouse', 'gamepad', 'system', 'benchmark']
const PHONE_EXTRAS = ['system', 'benchmark']
// The last phone/tablet flow test, derived from the list so the two never drift.
const PHONE_LAST = PHONE_FLOW[PHONE_FLOW.length - 1]!
const PHONE_COUNT = PHONE_FLOW.length

/** The signals the detector actually saw, straight from the page. */
async function detectionSignals(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(() => {
    const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } }
    return {
      ua: navigator.userAgent,
      maxTouchPoints: navigator.maxTouchPoints,
      coarsePointer: matchMedia('(pointer: coarse)').matches,
      hoverNone: matchMedia('(hover: none)').matches,
      shortSide: Math.min(screen.width, screen.height),
      uaDataMobile: nav.userAgentData?.mobile ?? null,
    }
  })
}

/** No horizontal scroll at this width — the phone/tablet report is the risk. */
async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow, 'horizontal overflow').toBeLessThanOrEqual(1)
}

async function openHome(page: Page, query = ''): Promise<void> {
  await page.goto(`${BASE}${query}`)
  await expect(page.locator('.hero__title')).toBeVisible()
}

/** The rail is a drawer on a phone; the home grid is the always-there list. */
async function homeModuleIds(page: Page): Promise<string[]> {
  return page
    .locator('#all-tests .test-card')
    .evaluateAll((links) => links.map((l) => (l.getAttribute('href') ?? '').replace('/test/', '')))
}

test.describe('desktop (default project)', () => {
  test('home lists the 9-test desktop flow and the 3 extras', async ({ page }) => {
    await openHome(page)
    const ids = await homeModuleIds(page)
    expect(ids).toEqual([
      'keyboard',
      'mouse',
      'touch',
      'microphone',
      'speakers',
      'webcam',
      'display',
      'battery',
      'benchmark',
    ])
    await expect(page.locator('.hero__facts')).toContainText('9 tests')
  })

  test('the crumb counts 9 and the switch reads Computer', async ({ page }) => {
    await openHome(page)
    // auto mode: the Auto option is the active one and names the detection
    await expect(page.locator('[data-testid="profile-auto"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(page.locator('[data-testid="profile-auto"]')).toContainText('Computer')
    await page.goto(`${BASE}test/keyboard`)
    await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test 1 of 9/)
  })
})

test.describe('iPhone 15', () => {
  test.use(IPHONE_15)

  test('home shows exactly the phone flow, in order', async ({ page }) => {
    await openHome(page)
    expect(await homeModuleIds(page)).toEqual(PHONE_FLOW)
    const extras = await page
      .locator('#extras .test-card')
      .evaluateAll((links) =>
        links.map((l) => (l.getAttribute('href') ?? '').replace('/test/', '')),
      )
    expect(extras).toEqual(PHONE_EXTRAS)
    // the flow tests plus the extras, and the hero count is the flow
    await expect(page.locator('.hero__facts')).toContainText(`${PHONE_COUNT} tests`)
    await expect(page.locator('[data-testid="profile-auto"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(page.locator('[data-testid="profile-auto"]')).toContainText('Phone')
  })

  test('the crumb counts the flow on the first phone test', async ({ page }) => {
    await openHome(page)
    await page.goto(`${BASE}test/display`)
    await expect(page.locator('.tp-head__crumb-current')).toHaveText(
      new RegExp(`Test 1 of ${PHONE_COUNT}`),
    )
  })

  test('the rail has no Keyboard, Mouse or Gamepad row', async ({ page }) => {
    // the rail lives in the drawer, which is reachable from a test page on a phone
    await openHome(page)
    await page.goto(`${BASE}test/display`)
    await page.locator('.topbar button[aria-controls="app-drawer"]').click()
    const rows = page.locator('.test-rail__row')
    const texts = await rows.allInnerTexts()
    expect(texts.some((t) => /Keyboard/i.test(t))).toBe(false)
    expect(texts.some((t) => /Mouse/i.test(t))).toBe(false)
    expect(texts.some((t) => /Gamepad/i.test(t))).toBe(false)
    // but the phone flow is there
    expect(texts.some((t) => /Display|Screen/i.test(t))).toBe(true)
  })

  test('the last phone flow test is last of all, and a pass goes to the report', async ({
    page,
  }) => {
    await openHome(page)
    // battery is the last flow test on both branches; main's test also
    // confirms nfc sits at position 11 of 12.
    await page.goto(`${BASE}test/${PHONE_LAST}`)
    await expect(page.locator('.tp-head__crumb-current')).toHaveText(
      new RegExp(`Test ${PHONE_COUNT} of ${PHONE_COUNT}`),
    )
    if (PHONE_LAST !== 'nfc') {
      await page.goto(`${BASE}test/nfc`)
      await expect(page.locator('.tp-head__crumb-current')).toHaveText(
        new RegExp(`Test ${PHONE_FLOW.indexOf('nfc') + 1} of ${PHONE_COUNT}`),
      )
      await page.goto(`${BASE}test/${PHONE_LAST}`)
    }
    const pass = page.locator('[data-testid="pass-button"]').first()
    await pass.click()
    await expect(page).toHaveURL(/\/report$/)
  })

  test('a hidden module still opens, marked as not part of the check', async ({ page }) => {
    await openHome(page)
    await page.goto(`${BASE}test/keyboard`)
    await expect(page.locator('[data-testid="hidden-module-note"]')).toBeVisible()
    await expect(page.locator('[data-testid="hidden-module-note"]')).toContainText(/phone/i)
    // no position, no prev/next
    await expect(page.locator('.tp-head__crumb-current')).toHaveCount(0)
  })

  test('no horizontal scroll on home, a test page and the report', async ({ page }) => {
    await openHome(page)
    await expectNoHorizontalScroll(page)
    await page.goto(`${BASE}test/display`)
    await expect(page.locator('.tl')).toBeVisible()
    await expectNoHorizontalScroll(page)
    await page.goto(`${BASE}report`)
    await expect(page.locator('.report-page')).toBeVisible()
    await expectNoHorizontalScroll(page)
  })
})

test.describe('Pixel 7', () => {
  test.use(PIXEL_7)

  test('home shows exactly the phone flow, in order', async ({ page }) => {
    await openHome(page)
    const sig = await detectionSignals(page)
    expect(sig.ua, 'the Pixel must report a Mobile UA').toContain('Mobile')
    expect(await homeModuleIds(page)).toEqual(PHONE_FLOW)
    await expect(page.locator('.hero__facts')).toContainText(`${PHONE_COUNT} tests`)
  })
})

test.describe('iPad Pro 11', () => {
  test.use(IPAD_PRO_11)

  test('home shows exactly the tablet flow, in order', async ({ page }) => {
    await openHome(page)
    // Audit M1 r1 #10: Playwright's Chromium touch emulation reports
    // maxTouchPoints = 1, so this descriptor reaches tablet through the
    // coarse-pointer + short-side fallback, NOT the iPadOS Macintosh rule.
    // Assert the rule that actually fired rather than assuming which one it is.
    const sig = await detectionSignals(page)
    expect(sig.ua, 'the iPad must report the iPadOS desktop-mode UA').toContain('Macintosh')
    expect(sig.maxTouchPoints, 'Chromium touch emulation reports a single touch point').toBe(1)
    expect(sig.coarsePointer, 'so the coarse-pointer fallback is what fires').toBe(true)
    expect(sig.shortSide, 'and the short side is above the phone cutoff').toBeGreaterThanOrEqual(
      600,
    )
    const ids = await homeModuleIds(page)
    expect(ids).toEqual(TABLET_FLOW)
    // …the keyboard is an extra, in its own section below the grid
    const extras = await page
      .locator('#extras .test-card')
      .evaluateAll((links) =>
        links.map((l) => (l.getAttribute('href') ?? '').replace('/test/', '')),
      )
    expect(extras).toEqual(TABLET_EXTRAS)
    await expect(page.locator('.hero__facts')).toContainText(`${PHONE_COUNT} tests`)
    await expect(page.locator('[data-testid="profile-auto"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(page.locator('[data-testid="profile-auto"]')).toContainText('Tablet')
  })

  test('the crumb counts the flow and the keyboard is an extra with no position', async ({
    page,
  }) => {
    await openHome(page)
    await page.goto(`${BASE}test/display`)
    await expect(page.locator('.tp-head__crumb-current')).toHaveText(
      new RegExp(`Test 1 of ${PHONE_COUNT}`),
    )
    await page.goto(`${BASE}test/keyboard`)
    await expect(page.locator('.tp-head__crumb-current')).toHaveCount(0)
  })
})

test.describe('iPadOS desktop-mode UA with real touch points', () => {
  test.use(IPAD_PRO_11)

  // The rule the descriptor above cannot reach: iPadOS 13+ reports a desktop
  // Macintosh UA, so only maxTouchPoints > 1 identifies it as a tablet.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 })
    })
  })

  test('the Macintosh rule fires on maxTouchPoints > 1', async ({ page }) => {
    await openHome(page)
    const sig = await detectionSignals(page)
    expect(sig.ua).toContain('Macintosh')
    expect(sig.maxTouchPoints).toBeGreaterThan(1)
    expect(await homeModuleIds(page)).toEqual(TABLET_FLOW)
    await expect(page.locator('[data-testid="profile-auto"]')).toContainText('Tablet')
  })
})

test.describe('the ?device= override', () => {
  test('?device=phone re-filters a desktop browser without a reload', async ({ page }) => {
    await openHome(page, '?device=phone')
    const ids = await homeModuleIds(page)
    expect(ids).not.toContain('keyboard')
    await expect(page.locator('.hero__facts')).toContainText(`${PHONE_COUNT} tests`)
    await expect(page.locator('[data-testid="profile-phone"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // the query is not persisted: a plain navigation is a desktop again
    await page.goto(`${BASE}`)
    await expect(page.locator('.hero__facts')).toContainText('9 tests')
  })

  test('the visible switch re-filters live, with no reload', async ({ page }) => {
    await openHome(page)
    const before = await page.evaluate(() => performance.getEntriesByType('navigation').length)
    await page.locator('[data-testid="profile-phone"]').click()
    await expect(page.locator('.hero__facts')).toContainText(`${PHONE_COUNT} tests`)
    expect(await homeModuleIds(page)).not.toContain('keyboard')
    await page.locator('[data-testid="profile-desktop"]').click()
    await expect(page.locator('.hero__facts')).toContainText('9 tests')
    // Audit M1 r1 #3: the "~M min" estimate follows the flow, so switching
    // profile must change it (a plain const computed once would not).
    const desktopTime = await page.locator('[data-testid="hero-time"]').innerText()
    await page.locator('[data-testid="profile-phone"]').click()
    await expect(page.locator('.hero__facts')).toContainText(`${PHONE_COUNT} tests`)
    const phoneTime = await page.locator('[data-testid="hero-time"]').innerText()
    expect(phoneTime, `desktop(${desktopTime}) vs phone(${phoneTime})`).not.toBe(desktopTime)
    await page.locator('[data-testid="profile-desktop"]').click()
    await expect(page.locator('[data-testid="hero-time"]')).toHaveText(desktopTime)
    // still the same document: no navigation happened
    expect(await page.evaluate(() => performance.getEntriesByType('navigation').length)).toBe(
      before,
    )
  })

  test('the Auto option follows detection again', async ({ page }) => {
    await openHome(page, '?device=phone')
    await expect(page.locator('.hero__facts')).toContainText(`${PHONE_COUNT} tests`)
    await page.locator('[data-testid="profile-auto"]').click()
    // a desktop browser detects desktop
    await expect(page.locator('.hero__facts')).toContainText('9 tests')
  })
})
