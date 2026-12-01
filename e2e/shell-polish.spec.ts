import { test, expect } from '@playwright/test'

/**
 * U1–U4 shell behaviour that the unit tests cannot see end to end:
 *   U1 one neutral "Unavailable" pattern (pill, rail sub-label, header)
 *   U2 "Live" only while the module streams, "Idle" otherwise
 *   U3 opening a test does not mark it "In progress"
 *   U4 prev/next and "Test N of N" follow the rail's grouped order
 */

const RAIL_ORDER = ['keyboard', 'gamepad', 'mouse', 'touch']

test.describe('unavailable pattern (U1)', () => {
    // /test/touch has no digitiser in this Chromium: the shell owns the state.
    test('shows one neutral Unavailable pill, rail label and Skip', async ({ page }) => {
        await page.goto('/test/touch')

        const block = page.getByTestId('module-unavailable')
        await expect(block).toBeVisible()

        // the pill is neutral (no red/amber tone class) and says "Unavailable"
        const pill = page.getByTestId('unavailable-pill')
        await expect(pill).toHaveText('Unavailable')
        const pillClass = (await pill.getAttribute('class')) ?? ''
        expect(pillClass).not.toMatch(/danger|warning|success|info/)

        // the rail sub-label uses the same short wording
        const railSub = page.getByTestId('rail-unavailable').first()
        await expect(railSub).toHaveText('Unavailable')

        // the module's own reason text is in the empty state
        await expect(page.locator('.kit-empty__body')).toContainText(/support/i)

        // a primary Skip is the action
        await expect(page.getByTestId('skip-button')).toBeVisible()
    })

    test('the rail never truncates the Unavailable label', async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto('/test/touch')
        const sub = page.getByTestId('rail-unavailable').first()
        await expect(sub).toBeVisible()
        const clipped = await sub.evaluate((el) => el.scrollWidth > el.clientWidth + 1)
        expect(clipped, 'rail sub-label is truncated').toBe(false)
    })
})

test.describe('live vs idle (U2)', () => {
    test('a freshly opened test is Idle, not Live', async ({ page }) => {
        await page.goto('/test/keyboard')
        await expect(page.locator('.topbar')).toBeVisible()
        await expect(page.getByTestId('idle-badge')).toBeVisible()
        await expect(page.getByTestId('readings-idle')).toBeVisible()
        await expect(page.getByTestId('live-badge')).toHaveCount(0)
        await expect(page.getByTestId('readings-live')).toHaveCount(0)
    })

    test('the stage header does not repeat the page H1', async ({ page }) => {
        await page.goto('/test/keyboard')
        const h1 = (await page.locator('h1').first().innerText()).trim()
        const stageHead = (await page.locator('.tl__stage-head').innerText()).trim()
        expect(h1.length).toBeGreaterThan(0)
        expect(stageHead).not.toContain(h1)
    })
})

test.describe('opening is not starting (U3)', () => {
    test('the rail light and header pill stay "Not started" until interaction', async ({ page }) => {
        await page.goto('/test/keyboard')
        await expect(page.locator('.topbar')).toBeVisible()

        // rail: no blue "running" ring just from opening the page
        await expect(page.getByTestId('status-light-keyboard')).toHaveAttribute('data-status', 'pending')
        // header pill: Not started
        await expect(page.locator('.tl__status')).toHaveText('Not started')

        // an interaction (a key press) is what starts it
        const surface = page.locator('[data-testid="keyboard-surface"]')
        await expect(surface).toHaveAttribute('data-ready', 'true')
        await page.keyboard.press('KeyA')
        await expect(page.locator('.tl__status')).toHaveText('In progress')
        await expect(page.getByTestId('status-light-keyboard')).toHaveAttribute('data-status', 'running')
    })
})

test.describe('one order everywhere (U4)', () => {
    test('prev/next follow the rail order, not the home grid', async ({ page }) => {
        await page.goto('/test/keyboard')
        await expect(page.locator('.topbar')).toBeVisible()

        // the rail's first group is Input, in this order
        const railNames = await page.locator('.test-rail__group').first().locator('.test-rail__name').allInnerTexts()
        expect(railNames.length).toBeGreaterThanOrEqual(4)

        // "Test 1 of N" on the first module of the rail order
        await expect(page.locator('.tp-head__crumb-current')).toHaveText(/1\s*\/\s*\d+/)

        // Next goes to the second module in the rail order (gamepad), not the
        // home-grid order's second entry (battery).
        await page.locator('.tp-head__nav button').last().click()
        await expect(page).toHaveURL(/\/test\/gamepad/)
        await expect(page.locator('.tp-head__crumb-current')).toHaveText(/2\s*\/\s*\d+/)

        // Previous returns to keyboard
        await page.locator('.tp-head__nav button').first().click()
        await expect(page).toHaveURL(/\/test\/keyboard/)
    })

    test('the home grid order matches the rail order', async ({ page }) => {
        await page.goto('/')
        await expect(page.locator('.topbar')).toBeVisible()
        const grid = page.locator('.tests__grid .overview__title')
        const titles = (await grid.allInnerTexts()).map((t) => t.trim())
        // the first four in the grid are the Input group, rail order
        expect(titles.slice(0, 4)).toEqual([
            'Keyboard Test',
            'Gamepad Test',
            'Mouse Test',
            'Touch Test',
        ])
    })
})

test.describe('390px top-bar targets (U7)', () => {
    test('every top-bar control is at least 32px', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 })
        await page.goto('/test/keyboard')
        await expect(page.locator('.topbar')).toBeVisible()

        const small = await page.evaluate(() => {
            const sel = '.topbar .icon-btn, .topbar .lang, .topbar .lang select, .topbar .tabs__item'
            return [...document.querySelectorAll(sel)]
                .map((el) => {
                    const r = el.getBoundingClientRect()
                    return { cls: el.getAttribute('class') ?? el.tagName, w: r.width, h: r.height }
                })
                .filter((b) => b.w > 0 && (b.w < 32 || b.h < 32))
        })
        expect(small, `controls under 32px: ${JSON.stringify(small)}`).toEqual([])
    })
})

test.describe('rail full height (U8)', () => {
    test('the rail background reaches the bottom of a tall page', async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto('/test/sensors')
        await expect(page.locator('.topbar')).toBeVisible()

        const box = await page.locator('.rail').boundingBox()
        expect(box).not.toBeNull()
        // the rail is as tall as the document, not one viewport
        const tall = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 100)
        expect(tall, 'page is not taller than the viewport').toBe(true)
        expect(box!.height).toBeGreaterThan(900)
    })
})

test.describe('404 card (N1)', () => {
    test('solid card, 404 eyebrow and a home link', async ({ page }) => {
        await page.goto('/nope')
        const card = page.locator('.notfound__card')
        await expect(card).toBeVisible()
        // solid, not dashed
        const style = await card.evaluate((el) => getComputedStyle(el).borderTopStyle)
        expect(style).toBe('solid')
        // small "404" cue
        await expect(page.locator('.notfound__eyebrow')).toHaveText('404')
        // both a primary and a secondary home link
        await expect(page.getByRole('link', { name: /overview/i })).toBeVisible()
    })
})

test.describe('kit page (K1–K4)', () => {
    test('no debug readout, no duplicate theme control, no eyebrows', async ({ page }) => {
        await page.goto('/kit')
        await expect(page.getByRole('heading', { level: 1, name: 'UI kit' })).toBeVisible()
        // K1: the "Active tab:" readout is gone
        await expect(page.getByText(/Active tab:/)).toHaveCount(0)
        // K4: the in-page Dark/Light segmented control is gone
        await expect(page.getByRole('radiogroup', { name: 'Theme' })).toHaveCount(0)
        // K3: no eyebrow paragraph above the section headings
        await expect(page.locator('.kit-section__eyebrow')).toHaveCount(0)
    })

    test('the empty state uses a gamepad icon, not a microphone', async ({ page }) => {
        await page.goto('/kit')
        const empty = page.locator('.kit-empty').first()
        await expect(empty).toBeVisible()
        // lucide renders <svg class="lucide lucide-gamepad2">; the mic is gone
        await expect(empty.locator('svg.lucide-gamepad2')).toHaveCount(1)
        await expect(empty.locator('svg.lucide-mic')).toHaveCount(0)
    })
})

test.describe('page container (K5)', () => {
    test('the test page starts at the same x as the kit page', async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto('/kit')
        await expect(page.locator('.kit-page')).toBeVisible()
        const kitX = (await page.locator('.kit-page').boundingBox())!.x

        await page.goto('/test/keyboard')
        await expect(page.locator('.test-page')).toBeVisible()
        const testX = (await page.locator('.test-page').boundingBox())!.x

        expect(Math.abs(kitX - testX)).toBeLessThanOrEqual(1)
    })
})

test.describe('disabled Pass (U5)', () => {
    test('a disabled Pass is neutral, not a faded success colour', async ({ page }) => {
        await page.goto('/test/gamepad')
        const pass = page.getByTestId('pass-button')
        await expect(pass).toBeDisabled()
        const bg = await pass.evaluate((el) => getComputedStyle(el).backgroundColor)
        const color = await pass.evaluate((el) => getComputedStyle(el).color)
        // neutral surface + neutral text, never the green success fill
        expect(bg).not.toMatch(/52,\s*211,\s*153/) // --color-success dark rgb
        expect(color).not.toMatch(/52,\s*211,\s*153/)
    })
})

test.describe('warning colour (K6)', () => {
    test('light theme warning is a clear amber, not rust', async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'light' })
        await page.goto('/kit')
        await expect(page.locator('.kit-page')).toBeVisible()
        const warning = await page.evaluate(() =>
            getComputedStyle(document.documentElement).getPropertyValue('--color-warning').trim(),
        )
        // a clear amber: red channel well above blue, and not the old rust #a34708
        expect(warning.toLowerCase()).not.toBe('#a34708')
        const hex = warning.replace('#', '')
        const r = parseInt(hex.slice(0, 2), 16)
        const g = parseInt(hex.slice(2, 4), 16)
        const b = parseInt(hex.slice(4, 6), 16)
        expect(r).toBeGreaterThan(0x90)
        expect(g).toBeGreaterThan(0x40)
        expect(b).toBeLessThan(0x20)
    })
})