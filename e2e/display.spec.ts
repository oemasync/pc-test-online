import { test, expect } from '@playwright/test'

test('display module', async ({ page }) => {
  const consoleErrors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => consoleErrors.push(error.message))

  // Headless Chromium refuses the real fullscreen request; record the call
  // so the spec can still prove the runner asks for it.
  await page.addInitScript(() => {
    ;(window as { __fullscreenRequested?: boolean }).__fullscreenRequested = false
    Element.prototype.requestFullscreen = async function () {
      ;(window as { __fullscreenRequested?: boolean }).__fullscreenRequested = true
    }
  })

  await page.goto('/test/display')

  // The SPA renders after the initial chunk evaluates; wait for the app root.
  await expect(page.getByRole('heading', { name: 'Display Test', exact: true })).toBeVisible()

  // D1: the pass button is enabled the moment the page loads, with nothing
  // run, measured or acknowledged. Marking a defect disables it.
  await expect(page.getByTestId('pass-button')).toBeEnabled()
  await expect(page.getByTestId('pass-button')).toBeVisible()

  // The photosensitivity warning gates the first fullscreen run. It is held
  // in memory (never persisted), so a reload asks again.
  await expect(page.getByTestId('photosensitivity-warning')).toBeVisible()
  // D5: the warning and the tab bar both span the card, so their right edges
  // align. Measured while the warning is still up.
  const edges = await page.evaluate(() => {
    const bar = document.querySelector('.tl__toolbar') as HTMLElement | null
    const warn = document.querySelector(
      '[data-testid="photosensitivity-warning"]',
    ) as HTMLElement | null
    const list = document.querySelector('.kit-tabs__list') as HTMLElement | null
    if (!bar || !warn || !list) return null
    // The toolbar has padding, so compare against its content box.
    const inner =
      bar.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(bar).paddingRight)
    return {
      inner,
      warn: warn.getBoundingClientRect().right,
      list: list.getBoundingClientRect().right,
    }
  })
  expect(edges).not.toBeNull()
  expect(Math.abs(edges!.inner - edges!.warn)).toBeLessThan(2)
  expect(Math.abs(edges!.inner - edges!.list)).toBeLessThan(2)

  await page.getByTestId('ack-warning').click()
  await expect(page.getByTestId('photosensitivity-warning')).toHaveCount(0)

  // Six sub-tests, each with a preview and a start button.
  await expect(page.getByRole('tab')).toHaveCount(6)
  await expect(page.getByTestId('display-refresh-chip')).toBeVisible()

  // D1: nothing has run yet, so the chip is neutral and the readings are dashes.
  await expect(
    page.locator('.stage__readout .stage__chip--muted', { hasText: 'Not tested' }),
  ).toBeVisible()
  await expect(page.locator('.tl__reading', { hasText: 'Dead pixel defects' })).toContainText('—')
  await expect(page.locator('.tl__reading', { hasText: 'Uniformity defects' })).toContainText('—')

  // Dead pixels: the fullscreen runner starts, steps and marks a defect.
  await page.getByTestId('runner-start').click()
  expect(
    await page.evaluate(
      () => (window as { __fullscreenRequested?: boolean }).__fullscreenRequested,
    ),
  ).toBe(true)
  const stage = page.getByTestId('runner-stage')
  await expect(stage).toBeVisible()
  await expect(page.getByTestId('runner-progress')).toContainText('Screen 1 of 9')
  // D3: one toolbar, title-case buttons that name their key.
  await expect(page.locator('[data-testid="runner-hud"]')).toContainText('Mark defect')
  await expect(page.locator('[data-testid="runner-hud"]')).toContainText('Defects marked: 0')
  await expect(page.locator('[data-testid="runner-hud"]')).not.toContainText('Screens:')
  await stage.click()
  await expect(page.getByTestId('runner-progress')).toContainText('Screen 2 of 9')
  await page.keyboard.press('d')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('dead-pixel-defects')).not.toHaveText('0')
  // D1: a marked defect is the one thing that disables Pass.
  await expect(page.getByTestId('pass-button')).toBeDisabled()

  // D6: the aside help note is a callout card.
  await expect(page.getByTestId('display-aside-note')).toBeVisible()

  // A marked defect is reported as a fail suggestion, never auto-concluded.
  await expect(page.locator('.tl__suggestion--fail')).toBeVisible()

  // Start over so the clean-run path can be measured.
  await page.reload()
  await expect(page.getByTestId('photosensitivity-warning')).toBeVisible()
  await page.getByTestId('ack-warning').click()

  // A clean refresh measurement alone is not evidence: the pass suggestion
  // also needs dead pixels, uniformity and gradients each run in fullscreen.
  await page.getByRole('tab', { name: /refresh/i }).click()
  await page.getByTestId('refresh-start').click()
  await expect(page.locator('.tl__suggestion--pass')).toHaveCount(0)

  for (const name of [/dead pixels/i, /uniformity/i, /gradients/i]) {
    await page.getByRole('tab', { name }).click()
    await page.getByTestId('runner-start').click()
  }

  // Refresh rate: a real rAF measurement lands within the 5 s window.
  await page.getByRole('tab', { name: /refresh/i }).click()
  await page.getByTestId('refresh-start').click()
  await expect(page.getByTestId('refresh-start')).toHaveText(/measuring/i)
  const rate = page.locator('.tl__reading', { hasText: /refresh rate/i })
  await expect(rate).not.toContainText('—', { timeout: 15000 })

  // Metrics are reported through the Readings panel.
  await expect(page.locator('.tl__readings-list .tl__reading')).toHaveCount(10)

  // A pass suggestion is offered once the panel is measured and clean.
  await expect(page.locator('.tl__suggestion--pass')).toBeVisible({ timeout: 15000 })

  await page.getByTestId('pass-button').click()
  await expect(page.locator('[data-testid="status-light-display"]')).toHaveAttribute(
    'data-status',
    'passed',
  )

  expect(consoleErrors).toEqual([])
})
