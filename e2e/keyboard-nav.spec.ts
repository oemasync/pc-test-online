import { test, expect, type Page } from '@playwright/test'

/**
 * Keyboard and screen-reader behaviour that axe cannot see: focus order, focus
 * visibility, the mobile drawer's focus trap, route-change focus, the polite
 * announcement channel, target size and reduced motion.
 *
 * Every assertion here is about the *computed* result (what a user gets), never
 * about a class name being present.
 */

/** Parse `#rrggbb` or `rgb(r, g, b)` into [r, g, b]. */
function parseColor(input: string): [number, number, number] {
  const value = input.trim()
  if (value.startsWith('#')) {
    const hex = value.slice(1)
    const full =
      hex.length === 3
        ? hex
            .split('')
            .map((c) => c + c)
            .join('')
        : hex
    return [
      parseInt(full.slice(0, 2), 16),
      parseInt(full.slice(2, 4), 16),
      parseInt(full.slice(4, 6), 16),
    ]
  }
  const nums = value.match(/\d+(\.\d+)?/g) ?? ['0', '0', '0']
  return [Number(nums[0]), Number(nums[1]), Number(nums[2])]
}

function luminance([r, g, b]: [number, number, number]): number {
  const channel = (c: number): number => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(a: string, b: string): number {
  const la = luminance(parseColor(a))
  const lb = luminance(parseColor(b))
  const light = Math.max(la, lb)
  const dark = Math.min(la, lb)
  return (light + 0.05) / (dark + 0.05)
}

/** Make the next programmatic focus() count as keyboard focus (:focus-visible). */
async function keyboardModality(page: Page): Promise<void> {
  await page.keyboard.press('Shift')
}

test.setTimeout(120_000)

/** The app is client-rendered and this host is shared: app-dependent waits get
 *  a longer budget than Playwright's 5s default, but assertions stay strict. */
const READY = { timeout: 30_000 }

test.describe('keyboard navigation', () => {
  test('skip link is the first tab stop and moves focus to main', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    const skip = page.locator('.skip-link')
    // the app is client-rendered: tabbing before it mounts focuses nothing
    await expect(skip).toBeAttached()
    await page.keyboard.press('Tab')

    await expect(skip).toBeFocused()
    await expect(skip).toBeInViewport()

    await page.keyboard.press('Enter')
    await expect(page.locator('#main-content')).toBeFocused()
  })

  test('focus ring is visible on the shell controls in dark and light', async ({ page }) => {
    for (const scheme of ['dark', 'light'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await keyboardModality(page)

      // The ring colour must have >= 3:1 against the page background (WCAG 2.4.11).
      const tokens = await page.evaluate(() => {
        const cs = getComputedStyle(document.documentElement)
        return {
          focus: cs.getPropertyValue('--color-focus').trim(),
          bg: cs.getPropertyValue('--color-bg').trim(),
        }
      })
      expect(contrast(tokens.focus, tokens.bg)).toBeGreaterThanOrEqual(3)

      const selectors = ['.brand', '.tabs__item', '.lang select', '.topbar__right .icon-btn']
      for (const selector of selectors) {
        const el = page.locator(selector).first()
        // Chrome drops :focus-visible when script focus follows script focus
        await keyboardModality(page)
        await el.focus()
        const ring = await el.evaluate((node) => {
          const cs = getComputedStyle(node)
          return {
            visible: node.matches(':focus-visible'),
            shadow: cs.boxShadow,
            outline: cs.outlineStyle,
          }
        })
        expect(ring.visible, `${selector} is not :focus-visible in ${scheme}`).toBe(true)
        expect(ring.shadow, `${selector} has no box-shadow ring in ${scheme}`).not.toBe('none')
        // two layers: a 2px gap in the page colour and the 2px indicator itself
        expect(ring.shadow).toMatch(/0px 0px 0px 4px/)
        expect(ring.outline).toBe('none')
      }
    }
  })

  test('dock buttons are keyboard operable and show a focus ring at 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/test/display')
    await expect(page.locator('.tl__dock')).toBeVisible(READY)
    await keyboardModality(page)

    const dockButtons = page.locator('.tl__dock-actions button')
    const count = await dockButtons.count()
    expect(count).toBeGreaterThanOrEqual(4)

    // every dock button keeps an accessible name at 390px, where the labels are
    // hidden and only the icons remain
    for (let i = 0; i < count; i += 1) {
      const name = await dockButtons
        .nth(i)
        .evaluate((node) => node.getAttribute('aria-label') ?? node.textContent?.trim() ?? '')
      expect(name.length, `dock button ${i} has no accessible name`).toBeGreaterThan(0)
    }

    // A gated control (Pass before the module has a reading) is disabled, not
    // focusable: that is correct, and it must not be a keyboard trap.
    const focusable = page.locator('.tl__dock-actions button:not([disabled])')
    const focusableCount = await focusable.count()
    expect(focusableCount).toBeGreaterThanOrEqual(3)

    for (let i = 0; i < focusableCount; i += 1) {
      const btn = focusable.nth(i)
      await keyboardModality(page)
      await btn.focus()
      const state = await btn.evaluate((node) => ({
        visible: node.matches(':focus-visible'),
        shadow: getComputedStyle(node).boxShadow,
      }))
      expect(state.visible, `dock button ${i} is not :focus-visible`).toBe(true)
      expect(state.shadow).not.toBe('none')
    }

    // Enter on Skip records the verdict (keyboard activation, not a click).
    const skip = page.locator('[data-testid="skip-button"]')
    await skip.focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('.tl__status')).toContainText('Skipped')
  })

  test('mobile drawer moves focus in, traps it, closes on Esc and returns focus', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/test/display')

    const trigger = page.locator('.topbar__left .icon-btn')
    await expect(trigger).toBeVisible(READY)
    await trigger.click()

    const drawer = page.locator('#app-drawer')
    await expect(drawer).toBeVisible()
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')

    // focus moved into the dialog
    await expect
      .poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('#app-drawer'))))
      .toBe(true)

    // Tab cycles inside the drawer for a few full loops
    for (let i = 0; i < 40; i += 1) {
      await page.keyboard.press('Tab')
      const inside = await page.evaluate(() =>
        Boolean(document.activeElement?.closest('#app-drawer')),
      )
      expect(inside, `focus escaped the drawer on Tab ${i}`).toBe(true)
    }

    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
    await expect(trigger).toBeFocused()
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  test('route change moves focus to the page heading and updates the title', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await expect(page.locator('.skip-link')).toBeAttached(READY)
    await expect(page).toHaveTitle(/Overview/i, READY)

    await keyboardModality(page)
    const card = page.locator('.test-card').first()
    await expect(card).toBeVisible(READY)
    await card.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/test\//)
    await expect(page.locator('h1').first()).toBeFocused(READY)
    await expect(page).toHaveTitle(/· PC Test Online$/, READY)

    // client-side navigation: the Report tab is in the shell
    await page.locator('.tabs__item[href="/report"]').click()
    await expect(page).toHaveURL(/\/report$/)
    await expect(page.locator('h1').first()).toBeFocused(READY)
    await expect(page).toHaveTitle(/Report/i, READY)
  })

  test('a verdict change is announced once through a polite live region', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/test/speakers')
    await expect(page.locator('.tl__dock')).toBeVisible(READY)

    // the dock status is a readout, not a second live region: announcing both it
    // and the toast makes a screen reader say the verdict twice
    expect(await page.locator('.tl__status').getAttribute('aria-live')).toBeNull()

    const live = page.locator('.toast-host[aria-live="polite"]')
    await page.locator('[data-testid="skip-button"]').click()
    await expect.poll(async () => (await live.textContent())?.trim() ?? '').toContain('skipped')
    await expect(page.locator('.tl__status')).toContainText('Skipped')
  })

  test('reduced motion removes shell transforms and transitions', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/test/display')

    const motion = await page.evaluate(() => {
      const offenders: string[] = []
      const nodes = document.querySelectorAll('.topbar, .topbar *, .app__main, .app__main *')
      nodes.forEach((node) => {
        const cs = getComputedStyle(node)
        const duration = (value: string): number =>
          value
            .split(',')
            .map((part) => parseFloat(part))
            .reduce((max, n) => (Number.isFinite(n) ? Math.max(max, n) : max), 0)
        if (duration(cs.transitionDuration) > 0.05) offenders.push(`transition ${node.className}`)
        if (duration(cs.animationDuration) > 0.05) offenders.push(`animation ${node.className}`)
      })
      return offenders
    })
    expect(motion).toEqual([])

    await page.locator('.topbar__left .icon-btn').click()
    const drawerTransform = await page
      .locator('#app-drawer')
      .evaluate((el) => getComputedStyle(el).transform)
    expect(drawerTransform).toBe('none')
  })

  test('interactive targets are at least 24x24 at 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    for (const route of ['/', '/report', '/kit', '/this-route-does-not-exist']) {
      await page.goto(route)
      const small = await page.evaluate(() => {
        const selector =
          'button, select, input, textarea, a[href], [role="button"], [role="radio"], [role="tab"], [role="switch"]'
        const bad: string[] = []
        document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
          const cs = getComputedStyle(el)
          if (cs.display === 'none' || cs.visibility === 'hidden') return
          const r = el.getBoundingClientRect()
          if (r.width === 0 || r.height === 0) return
          // inline links are exempt from the target-size floor (WCAG 2.5.8 inline)
          if (cs.display === 'inline' && el.tagName === 'A') return
          if (r.width < 24 || r.height < 24) {
            bad.push(
              `${el.tagName.toLowerCase()}.${el.className} ${Math.round(r.width)}x${Math.round(r.height)}`,
            )
          }
        })
        return bad
      })
      expect(small, `small targets on ${route}: ${small.join(', ')}`).toEqual([])
    }
  })
})
