import { test, expect } from '@playwright/test'

test('mouse module', async ({ page }) => {
  const consoleErrors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => consoleErrors.push(err.message))

  await page.goto('/test/mouse')

  const pad = page.locator('[data-testid="mouse-surface"]')
  await expect(pad).toBeVisible()

  // left, middle, right buttons light up and stay tested
  await pad.click({ button: 'left' })
  await pad.click({ button: 'middle' })
  await pad.click({ button: 'right' })
  await expect(page.getByTestId('mouse-button-0')).toHaveClass(/is-tested/)
  await expect(page.getByTestId('mouse-button-1')).toHaveClass(/is-tested/)
  await expect(page.getByTestId('mouse-button-2')).toHaveClass(/is-tested/)

  // contextmenu suppressed inside the pad only
  const ctx = await pad.evaluate((el) => {
    const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    el.dispatchEvent(e)
    return e.defaultPrevented
  })
  expect(ctx).toBe(true)

  // wheel: all four directions
  await page.mouse.move(20, 20)
  const wheelBox = await page.getByTestId('wheel-surface').boundingBox()
  expect(wheelBox).not.toBeNull()
  await page.mouse.move(wheelBox!.x + 5, wheelBox!.y + 5)
  await page.mouse.wheel(0, -100)
  await page.mouse.wheel(0, 100)
  await expect(page.getByTestId('wheel-up')).toHaveClass(/is-tested/)
  await expect(page.getByTestId('wheel-down')).toHaveClass(/is-tested/)

  // polling: moving generates samples
  const samplesBefore = Number(await page.getByTestId('polling-samples').innerText())
  for (let i = 0; i < 24; i += 1) {
    await page.mouse.move(wheelBox!.x + 10 + i * 3, wheelBox!.y + 10 + i * 3)
  }
  await expect
    .poll(async () => Number(await page.getByTestId('polling-samples').innerText()))
    .toBeGreaterThan(samplesBefore)

  // drag tab: drag the chip from A to B
  await page.getByRole('tab', { name: /Drag/ }).click()
  const chip = page.getByTestId('drag-box')
  const cb = await chip.boundingBox()
  expect(cb).not.toBeNull()
  await page.mouse.move(cb!.x + cb!.width / 2, cb!.y + cb!.height / 2)
  await page.mouse.down()
  await page.mouse.move(cb!.x + 220, cb!.y + cb!.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByTestId('drag-done')).toBeVisible()

  // back/forward optional: skip in automated run
  await page.getByRole('tab', { name: /Buttons/ }).click()
  const skip = page.getByTestId('skip-back-forward')
  if (await skip.isVisible().catch(() => false)) await skip.click()

  await page.getByTestId('pass-button').click()
  await expect(page.getByTestId('status-light-mouse')).toHaveAttribute('data-status', 'passed')

  expect(consoleErrors).toEqual([])
})