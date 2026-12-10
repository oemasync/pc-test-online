import { readFile } from 'node:fs/promises'

import { test, expect } from '@playwright/test'

test('report score and share link', async ({ page }) => {
  await page.goto('/test/keyboard')
  // The surface is the readiness marker: its window listeners are attached.
  await expect(page.locator('[data-testid="keyboard-surface"]')).toHaveAttribute(
    'data-ready',
    'true',
  )
  await page.keyboard.press('KeyA')
  await page.getByRole('button', { name: 'Pass' }).click()

  await page.goto('/report')
  await expect(page.locator('main')).toContainText('Passed')
})

test('shared report banner', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/test/keyboard')
  // The surface is the readiness marker: its window listeners are attached.
  await expect(page.locator('[data-testid="keyboard-surface"]')).toHaveAttribute(
    'data-ready',
    'true',
  )
  await page.keyboard.press('KeyA')
  await page.getByRole('button', { name: 'Pass' }).click()

  await page.goto('/report')
  await page.getByRole('button', { name: 'Share link' }).click()
  const input = page.locator('input[readonly]')
  let url: string
  if (await input.isVisible().catch(() => false)) {
    url = await input.inputValue()
  } else {
    url = await page.evaluate(() => navigator.clipboard.readText())
  }
  await page.goto(url)
  await expect(page.locator('body')).toContainText('You are viewing a shared report')
})

test('html download', async ({ page }) => {
  await page.goto('/test/keyboard')
  // The surface is the readiness marker: its window listeners are attached.
  await expect(page.locator('[data-testid="keyboard-surface"]')).toHaveAttribute(
    'data-ready',
    'true',
  )
  await page.keyboard.press('KeyA')
  await page.getByRole('button', { name: 'Pass' }).click()
  await page.goto('/report')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download report' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.html$/)
})

test('html download is a snapshot of the live report', async ({ page, context }) => {
  await page.goto('/test/keyboard')
  await expect(page.locator('[data-testid="keyboard-surface"]')).toHaveAttribute(
    'data-ready',
    'true',
  )
  await page.keyboard.press('KeyA')
  await page.getByRole('button', { name: 'Pass' }).click()
  await page.goto('/report')
  await expect(page.getByTestId('report-download')).toBeEnabled()

  const downloadPromise = page.waitForEvent('download')
  await page.getByTestId('report-download').click()
  const download = await downloadPromise
  const path = test.info().outputPath('report-export.html')
  await download.saveAs(path)
  expect(path).toMatch(/\.html$/)

  // A2: the fonts the page renders with travel with the file, so opening it
  // from disk does not fall back to a system font.
  const html = await readFile(path, 'utf-8')
  expect(html).toContain('data:font/woff2')
  expect(html).not.toMatch(/url\(["']?\/assets\/[^"')]*\.woff2/)
  // A3: an empty History section is not report content.
  expect(html).not.toContain('No saved sessions')

  const exported = await context.newPage()
  await exported.goto(`file://${path}`)
  await expect(exported.locator('body')).toContainText('Your PC health report')
  // The score gauge is inline SVG, carried over from the page.
  await expect(exported.locator('.report-page__score svg')).toHaveCount(1)
  await expect(exported.locator('.worker__title', { hasText: 'Keyboard Test' })).toHaveCount(1)
  // The footer is a sibling of the content inside one padded container, so its
  // left edge is the title's left edge (it used to sit one padding to the left).
  // The footer reuses the page container, so its text (not just its box) starts
  // where the title starts.
  const lefts = await exported.evaluate(() => {
    const x = (sel: string) => document.querySelector(sel)!.getBoundingClientRect().x
    return { title: x('.report-page__title'), footer: x('.report-export__footer p') }
  })
  expect(Math.round(lefts.footer)).toBe(Math.round(lefts.title))
  // No interactive chrome survived the clone.
  await expect(exported.locator('button')).toHaveCount(0)
  await expect(exported.locator('input')).toHaveCount(0)
  await expect(exported.locator('script')).toHaveCount(0)
  await expect(exported.getByTestId('report-download')).toHaveCount(0)
  await exported.close()
})
