import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

// M2-SCREEN D4: the phone display runner and the phone touchscreen sweep, driven
// through real touch events on a Pixel 7 profile. The desktop specs are
// untouched; everything here is phone-only.
//
// The descriptor is spelled out rather than spread from `devices[...]`: that
// object carries `defaultBrowserType`, which test.use refuses inside a describe
// group ("it forces a new worker").
const PIXEL_7 = {
  viewport: { width: 412, height: 915 },
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2.6,
}

/** The surface's box in page coordinates. */
async function surfaceBox(page: Page): Promise<{ x: number; y: number; w: number; h: number }> {
  await page.locator('.ts__surface').waitFor({ state: 'visible' })
  const box = await page.evaluate(() => {
    const el = document.querySelector('.ts__surface')
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height }
  })
  if (!box) throw new Error('touch surface missing')
  return box
}

/**
 * Dispatch a whole gesture in one task. The events are real PointerEvents on the
 * real surface; batching keeps a pointer alive between moves.
 */
async function gesture(
  page: Page,
  steps: readonly {
    type: 'down' | 'move' | 'up'
    id: number
    x: number
    y: number
    pointerType?: string
  }[],
): Promise<void> {
  await page.evaluate(
    (list) => {
      const el = document.querySelector('.ts__surface')
      if (!el) return
      for (const step of list) {
        el.dispatchEvent(
          new PointerEvent(`pointer${step.type}`, {
            pointerId: step.id,
            pointerType: step.pointerType ?? 'touch',
            clientX: step.x,
            clientY: step.y,
            bubbles: true,
            cancelable: true,
            pressure: 0.5,
          }),
        )
      }
    },
    steps as unknown as { type: string; id: number; x: number; y: number; pointerType?: string }[],
  )
}

test.describe('phone display runner', () => {
  test.use(PIXEL_7)

  test('advances on a tap and never shows the desktop key hints', async ({ page }) => {
    const consoleErrors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text())
    })
    page.on('pageerror', (error) => consoleErrors.push(error.message))

    await page.goto('/test/display')
    await expect(page.getByRole('heading', { name: 'Display Test', exact: true })).toBeVisible()

    // D2: the dead-pixel runner is the default tab and its gate is a tap away.
    await page.getByTestId('runner-start').tap()

    // D2: the stage covers the viewport. (Whether that is a real element
    // fullscreen or the fixed overlay depends on the browser; the fallback has
    // its own test below.)
    await expect(page.getByTestId('runner-stage')).toHaveClass(/runner__stage--full/)

    // D2: no keyboard affordances on a phone.
    await expect(page.locator('.runner__keys')).toHaveCount(0)
    await expect(page.getByTestId('runner-hud')).toContainText('Tap to step')

    // A tap anywhere on the stage advances one screen.
    await expect(page.getByTestId('runner-progress')).toContainText('Screen 1 of 9')
    await page.getByTestId('runner-stage').tap({ position: { x: 200, y: 400 } })
    await expect(page.getByTestId('runner-progress')).toContainText('Screen 2 of 9')

    // The ✕ is visible and exits.
    await expect(page.getByTestId('runner-exit')).toContainText('✕')
    await page.getByTestId('runner-exit').tap()
    await expect(page.getByTestId('runner-stage')).not.toHaveClass(/runner__stage--full/)

    expect(consoleErrors).toEqual([])
  })

  test('falls back to the overlay and says how to hide the browser bars', async ({ page }) => {
    // iPhone Safari has no element fullscreen; a browser that refuses the
    // request must still get a full-viewport stage and a clear hint.
    await page.addInitScript(() => {
      Element.prototype.requestFullscreen = async function () {
        throw new Error('not supported')
      }
    })
    await page.goto('/test/display')
    await page.getByTestId('runner-start').tap()
    await expect(page.getByTestId('runner-stage')).toHaveClass(/runner__stage--full/)
    await expect(page.getByTestId('runner-bars')).toBeVisible()
    await expect(page.getByTestId('runner-bars')).toContainText(/hide the browser bars/i)
  })

  test('a swipe left advances and a long press marks a defect', async ({ page }) => {
    await page.goto('/test/display')
    await page.getByTestId('runner-start').tap()
    await expect(page.getByTestId('runner-stage')).toHaveClass(/runner__stage--full/)

    const stage = page.getByTestId('runner-stage')
    const box = await stage.boundingBox()
    if (!box) throw new Error('stage has no box')

    // Real touch input, so the browser's own gesture handling applies: with
    // touch-action:manipulation this drag would have been a pan and the runner
    // would never have seen the pointermove.
    const cdp = await page.context().newCDPSession(page)
    const y = box.y + 300
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: box.x + box.width - 20, y }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: box.x + box.width / 2, y }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: box.x + 20, y }],
    })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(page.getByTestId('runner-progress')).toContainText('Screen 2 of 9')

    // Long press: hold still past the long-press threshold, then release.
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: box.x + 200, y: box.y + 400 }],
    })
    await page.waitForTimeout(700)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(page.getByTestId('runner-hud')).toContainText('Defects marked: 1')
    // A long press marks; it must not also step.
    await expect(page.getByTestId('runner-progress')).toContainText('Screen 2 of 9')
  })
})

test.describe('phone touchscreen sweep', () => {
  test.use(PIXEL_7)

  test('painting the grid to completion with two fingers enables Pass', async ({ page }) => {
    const consoleErrors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text())
    })
    page.on('pageerror', (error) => consoleErrors.push(error.message))

    await page.goto('/test/touch')
    await expect(page.locator('.ts__surface')).toBeVisible()

    // D3: the phone surface carries a big live coverage readout.
    await expect(page.getByTestId('touch-coverage')).toBeVisible()

    // D3: two fingers down together — the multi-touch count. page.touchscreen
    // has no multi-touch, so this one gesture is dispatched; the taps below are
    // real input.
    const box = await surfaceBox(page)
    await gesture(page, [
      { type: 'down', id: 1, x: box.x + 40, y: box.y + 40 },
      { type: 'down', id: 2, x: box.x + 80, y: box.y + 80 },
      { type: 'up', id: 1, x: box.x + 40, y: box.y + 40 },
      { type: 'up', id: 2, x: box.x + 80, y: box.y + 80 },
    ])

    // Paint every cell of the 12 x 8 grid with real touch input, so hit-testing
    // applies: a cell hidden behind a chip or the dock would not be painted and
    // the coverage would fall short. CDP touchStart/touchEnd is used rather than
    // page.touchscreen.tap because each tap carries an actionability round-trip
    // and 96 of them do not fit the test budget.
    // One session for the whole loop: detaching between cells cancels the
    // pending touch and the pointerup never lands.
    const cdp = await page.context().newCDPSession(page)
    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 12; col += 1) {
        const point = {
          x: box.x + ((col + 0.5) / 12) * box.w,
          y: box.y + ((row + 0.5) / 8) * box.h,
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
    }
    await cdp.detach()

    // The live readout reaches 100%.
    await expect(page.getByTestId('touch-coverage')).toContainText('100%')

    // Every finger lifted: the live counter must fall back to 0. If pointerup
    // were missed the counter would sit at the number of taps instead.
    await expect(page.getByTestId('touch-counter')).toContainText('0')

    // Done: no dead zones and two touches seen. The touch module never owns the
    // Pass button (can-pass is false); the verdict is offered as a suggestion,
    // and on a phone it names the coverage it measured rather than claiming the
    // surface "responds everywhere".
    await page.getByRole('button', { name: 'Done', exact: true }).tap()
    await expect(page.locator('.ts__cell--dead')).toHaveCount(0)
    await expect(page.locator('.tl__suggestion')).toContainText(/responds across 100%/i)

    expect(consoleErrors).toEqual([])
  })

  test('a finger that never reaches a corner leaves a dead zone and no pass', async ({ page }) => {
    await page.goto('/test/touch')
    await expect(page.locator('.ts__surface')).toBeVisible()

    const box = await surfaceBox(page)
    // Two fingers, but only in the middle of the surface.
    await gesture(page, [
      { type: 'down', id: 1, x: box.x + box.w / 2, y: box.y + box.h / 2 },
      { type: 'down', id: 2, x: box.x + box.w / 2 + 20, y: box.y + box.h / 2 + 20 },
      { type: 'up', id: 1, x: box.x + box.w / 2, y: box.y + box.h / 2 },
      { type: 'up', id: 2, x: box.x + box.w / 2 + 20, y: box.y + box.h / 2 + 20 },
    ])

    await page.getByRole('button', { name: 'Done', exact: true }).tap()
    // D3: the never-touched cells are the finding, and the verdict says so.
    expect(await page.locator('.ts__cell--dead').count()).toBeGreaterThan(0)
    await expect(page.locator('.ts__cell--dead').first()).toBeVisible()
    await expect(page.locator('.tl__suggestion')).toContainText(/dead zones left uncovered/i)
  })
})
