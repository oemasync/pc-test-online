import { test, expect } from '@playwright/test'

test('kit page', async ({ page }) => {
  // the kit page asserts the dark token values, so pin the scheme
  await page.emulateMedia({ colorScheme: 'dark' })
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(err.message))

  await page.goto('/kit')
  await expect(page.getByRole('heading', { level: 1, name: 'UI kit' })).toBeVisible()

  // F2: the kit sections mount lazily as they approach the viewport, so walk the
  // page once before asserting on components further down. Without this the
  // meter/switch/tabs sections are not in the DOM yet.
  await page.evaluate(async () => {
    const step = Math.round(window.innerHeight * 0.75)
    for (let y = 0; y <= document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y)
      await new Promise((r) => setTimeout(r, 60))
    }
    window.scrollTo(0, 0)
  })

  // token sanity
  const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim())
  expect(accent).toBe('#fafafa')

  // primary button fill
  const primaryBg = await page.locator('.kit-button--primary').first().evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(primaryBg).toBe('rgb(250, 250, 250)')

  // meter fill non-zero
  const meterFill = page.locator('.kit-meter__fill').first()
  const fillBox = await meterFill.boundingBox()
  expect(fillBox).not.toBeNull()
  expect(fillBox!.width).toBeGreaterThan(0)
  expect(fillBox!.height).toBeGreaterThan(0)
  const fillBg = await meterFill.evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(fillBg).not.toBe('rgba(0, 0, 0, 0)')

  // KitSegmented changes on ArrowRight
  const seg = page.getByRole('radiogroup', { name: 'Range' })
  const mid = seg.getByRole('radio', { name: 'Mid' })
  await mid.focus()
  await page.keyboard.press('ArrowRight')
  await expect(seg.getByRole('radio', { name: 'High' })).toHaveAttribute('aria-checked', 'true')

  // KitSwitch toggles aria-checked with Space
  const sw = page.getByRole('switch', { name: 'Monitoring' })
  await expect(sw).toHaveAttribute('aria-checked', 'false')
  await sw.focus()
  await page.keyboard.press('Space')
  await expect(sw).toHaveAttribute('aria-checked', 'true')

  // KitTabs moves selection with ArrowRight
  const tabs = page.getByRole('tablist', { name: 'Views' })
  const firstTab = tabs.getByRole('tab').first()
  await firstTab.focus()
  await page.keyboard.press('ArrowRight')
  await expect(tabs.getByRole('tab').nth(1)).toHaveAttribute('aria-selected', 'true')

  expect(errors).toEqual([])
})


// P1: the kit page was 407px wide at a 390px viewport — two 160px gauges in
// one row pushed the document sideways. Nothing may scroll horizontally.
test('kit page does not scroll sideways at 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/kit')
  await expect(page.locator('.kit-page')).toBeVisible()

  const dims = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(dims.scroll).toBeLessThanOrEqual(dims.client)
})
