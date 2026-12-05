import { test, expect } from '@playwright/test'

// Phone width: the board must stay legible and scroll instead of shrinking.
test.use({ viewport: { width: 390, height: 844 } })

test('keyboard at 390px keeps 28px keys and scrolls', async ({ page }) => {
  await page.goto('/test/keyboard')
  await expect(page.locator('[data-testid="keyboard-surface"]')).toHaveAttribute(
    'data-ready',
    'true',
  )

  const scroller = page.locator('[data-testid="keyboard-scroll"]')
  await expect(scroller).toBeVisible()

  // The strip scrolls sideways rather than squeezing the caps.
  const scrolls = await scroller.evaluate((el) => el.scrollWidth > el.clientWidth)
  expect(scrolls).toBe(true)

  // Every cap is at least 28px wide, and no legend is smaller than 11px
  // (--fs-2xs): the floor used to be 9-10px, which is unreadable.
  const keys = await page.locator('.kb__key').evaluateAll((els) =>
    els.map((el) => ({
      w: el.getBoundingClientRect().width,
      font: Number.parseFloat(getComputedStyle(el).fontSize),
    })),
  )
  expect(keys.length).toBeGreaterThan(40)
  for (const k of keys) {
    expect(k.w, `key width ${k.w}`).toBeGreaterThanOrEqual(28)
    expect(k.font, `legend font ${k.font}`).toBeGreaterThanOrEqual(11)
  }

  // S1/C: a legend wider than its cap is ellipsised, never hard-clipped
  // mid-glyph. PrtSc/ScrLk/Pause are the longest legends on 1u caps.
  const clipped = await page.locator('.kb__legend').evaluateAll((els) =>
    els
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => ({
        text: el.textContent ?? '',
        overflow: getComputedStyle(el).textOverflow,
      })),
  )
  for (const entry of clipped) {
    expect(entry.overflow, `${entry.text} overflow style`).toBe('ellipsis')
  }
  const legendSample = await page
    .getByTestId('key-PrintScreen')
    .locator('.kb__legend')
    .evaluate((el) => ({
      overflow: getComputedStyle(el).textOverflow,
      font: Number.parseFloat(getComputedStyle(el).fontSize),
    }))
  expect(legendSample.overflow).toBe('ellipsis')
  expect(legendSample.font).toBeGreaterThanOrEqual(11)

  // Tested keys read by fill, not by the corner check glyph.
  await expect(page.locator('.kb__check').first()).toBeHidden()
})

// The 390px tested state has no glyph, so the only thing separating a tested cap
// from an untouched one is its tone. Assert the rendered fill actually differs.
test('keyboard at 390px fills a tested key after press and release', async ({ page }) => {
  await page.goto('/test/keyboard')
  await expect(page.locator('[data-testid="keyboard-surface"]')).toHaveAttribute(
    'data-ready',
    'true',
  )

  const tested = page.getByTestId('key-KeyA')
  const untested = page.getByTestId('key-KeyJ')
  const fill = (locator: typeof tested) =>
    locator.evaluate((el) => getComputedStyle(el).backgroundColor)

  // Positive control: before anything is pressed the two caps match.
  const before = await fill(tested)
  expect(before).toBe(await fill(untested))

  await page.keyboard.press('a')
  await expect(tested).toHaveClass(/is-tested/)

  // The fill is the only carrier at this width, so it must move.
  await expect.poll(() => fill(tested)).not.toBe(before)
  expect(await fill(tested)).not.toBe(await fill(untested))
})
