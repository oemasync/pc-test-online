import { test, expect } from '@playwright/test'

/* Audit round 1 #2 (visual F). The verdict dock is sticky at the bottom of the
   viewport on narrow screens, so content scrolled to the end of the viewport used
   to sit behind it. Two real-browser assertions:

   1. the document scroller (html — .tl is not a scroll container, so a
      scroll-padding-bottom on .tl can never have any effect) reserves the dock
      height, so an anchored jump / scrollIntoView lands above the dock;
   2. scrolled to the bottom of a long test page, the last content element ends
      at or above the dock's top edge.

   This replaces a tautological unit test that only grepped the stylesheet text
   for scroll-padding-bottom on .tl. */

const VIEWPORT = { width: 390, height: 844 }

test('the sticky dock does not cover content at 390px', async ({ page }) => {
  await page.setViewportSize(VIEWPORT)
  await page.goto('/test/system')
  await expect(page.locator('.tl__dock')).toBeVisible()

  // Wait for the module body to render (lazy chunk).
  await expect(page.locator('.tl__stage-body > *').first()).toBeVisible()

  const last = page.locator('.tl__stage-body > *').last()
  const dock = page.locator('.tl__dock')

  // 1. an anchored jump to the end of the content must clear the dock.
  await last.evaluate((el) => el.scrollIntoView({ block: 'end' }))
  await page.waitForTimeout(250)
  const anchored = await last.boundingBox()
  const dockBox = await dock.boundingBox()
  expect(anchored).not.toBeNull()
  expect(dockBox).not.toBeNull()
  const anchoredBottom = anchored!.y + anchored!.height
  expect(
    anchoredBottom,
    `anchored last content bottom ${anchoredBottom} must be at or above the dock top ${dockBox!.y}`,
  ).toBeLessThanOrEqual(dockBox!.y + 1)

  // 2. the real scroller reserves the dock height.
  const scrollPadding = await page.evaluate(
    () => getComputedStyle(document.documentElement).scrollPaddingBottom,
  )
  expect(
    parseFloat(scrollPadding),
    `html scroll-padding-bottom was ${scrollPadding}`,
  ).toBeGreaterThan(0)

  // 3. and so does the bottom of the page.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await page.waitForTimeout(250)
  const atEnd = await last.boundingBox()
  expect(atEnd).not.toBeNull()
  const atEndBottom = atEnd!.y + atEnd!.height
  expect(
    atEndBottom,
    `last content bottom ${atEndBottom} must be at or above the dock top ${dockBox!.y}`,
  ).toBeLessThanOrEqual(dockBox!.y + 1)
})
