import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

/** The surface's box in page coordinates. */
async function surfaceBox(page: Page): Promise<{ x: number; y: number; w: number; h: number }> {
    // The module is lazily imported, so wait for the surface to mount first.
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
 * real surface; batching them keeps the pointer alive between moves (a pointer
 * that is released between tasks is gone, and the surface correctly ignores it).
 */
async function gesture(
    page: Page,
    steps: readonly { type: 'down' | 'move' | 'up'; id: number; x: number; y: number; pointerType?: string; extra?: Record<string, number> }[],
): Promise<void> {
    await page.evaluate((steps) => {
        const el = document.querySelector('.ts__surface')
        if (!el) return
        for (const step of steps) {
            el.dispatchEvent(
                new PointerEvent(`pointer${step.type}`, {
                    pointerId: step.id,
                    pointerType: step.pointerType ?? 'touch',
                    clientX: step.x,
                    clientY: step.y,
                    bubbles: true,
                    cancelable: true,
                    pressure: 0.5,
                    ...(step.extra ?? {}),
                }),
            )
        }
    }, steps as unknown as { type: string; id: number; x: number; y: number; pointerType?: string; extra?: Record<string, number> }[])
}

/** Sweep one finger over every grid row until the surface is fully covered. */
async function sweep(page: Page, passes = 4): Promise<void> {
    await page.locator('.ts__surface').waitFor({ state: 'visible' })
    const { x, y, w, h } = await surfaceBox(page)
    const steps: { type: 'down' | 'move' | 'up'; id: number; x: number; y: number }[] = [
        { type: 'down', id: 1, x: x + 3, y: y + 3 },
    ]
    const rows = 8
    for (let r = 0; r < rows * passes; r += 1) {
        const yy = y + (h * ((r % rows) + 0.5)) / rows
        const ltr = Math.floor(r / rows) % 2 === 0
        const xs = ltr ? x + 3 : x + w - 3
        const xe = ltr ? x + w - 3 : x + 3
        for (let i = 0; i <= 24; i += 1) {
            steps.push({ type: 'move', id: 1, x: xs + ((xe - xs) * i) / 24, y: yy })
        }
    }
    steps.push({ type: 'up', id: 1, x: x + 3, y: y + h - 3 })
    await gesture(page, steps)
}

/** Poll a reading instead of sleeping a fixed time. */
async function waitForReading(page: Page, read: () => Promise<boolean>): Promise<void> {
    const deadline = Date.now() + 8000
    while (Date.now() < deadline) {
        if (await read()) return
        await page.waitForTimeout(120)
    }
    throw new Error('reading never reached the expected state')
}

test.describe('touch (hasTouch)', () => {
    test.use({ hasTouch: true, isMobile: true })

    test('paints coverage, counts simultaneous touches and offers a pass', async ({ page }) => {
        await page.goto('/test/touch')
        await expect(page.locator('.ts__surface')).toBeVisible()

        const coverage = page.locator('.tl__reading').filter({ hasText: 'Coverage' }).first()
        await expect(coverage.locator('.tl__reading-value')).toHaveText('—')

        await sweep(page)
        await waitForReading(page, async () => (await coverage.innerText()).includes('100'))

        // Three fingers down at once: the counter reports the peak.
        const { x, y, w, h } = await surfaceBox(page)
        await gesture(page, [
            { type: 'down', id: 11, x: x + w * 0.3, y: y + h * 0.4 },
            { type: 'down', id: 12, x: x + w * 0.6, y: y + h * 0.5 },
            { type: 'down', id: 13, x: x + w * 0.45, y: y + h * 0.7 },
        ])
        await expect(page.locator('.ts__counter-value')).toHaveText('3')
        await waitForReading(page, async () => {
            const max = page.locator('.tl__reading').filter({ hasText: 'Max touches' }).first()
            return Number(await max.locator('.tl__reading-value').innerText()) >= 3
        })

        // The verdict is only offered once the technician says the sweep is done.
        await expect(page.locator('.tl__suggestion')).toHaveCount(0)
        await page.locator('.ts__bar').getByRole('button', { name: /Done/i }).click()
        await expect(page.locator('.tl__suggestion')).toContainText(/everywhere/i)
    })

    test('precision tab records an average offset in pixels', async ({ page }) => {
        await page.goto('/test/touch')
        await page.locator('.kit-tabs__list').getByRole('tab', { name: /Precision/ }).click()

        const { x, y, w, h } = await surfaceBox(page)
        // Targets sit at a quarter, a half and three quarters of each axis.
        const steps: { type: 'down' | 'up'; id: number; x: number; y: number }[] = []
        let id = 20
        for (let row = 0; row < 3; row += 1) {
            for (let col = 0; col < 3; col += 1) {
                id += 1
                const px = x + (w * (col + 1)) / 4 + 4
                const py = y + (h * (row + 1)) / 4 - 3
                steps.push({ type: 'down', id, x: px, y: py }, { type: 'up', id, x: px, y: py })
            }
        }
        await gesture(page, steps)

        const precision = page.locator('.tl__reading').filter({ hasText: 'Precision' }).first()
        await waitForReading(page, async () => (await precision.innerText()) !== '—')
        await expect(page.locator('.ts__target--hit')).toHaveCount(9)
        // A deliberate 4-5px offset must be reported in px, not as a boolean.
        await expect(precision.locator('.tl__reading-unit')).toHaveText('px')
    })

    test('pen input reports pressure and tilt', async ({ page }) => {
        await page.goto('/test/touch')
        const { x, y, w, h } = await surfaceBox(page)

        const cx = x + w * 0.5
        const cy = y + h * 0.5
        const pen = { pointerType: 'pen', extra: { pressure: 0.8, tiltX: 30, tiltY: -20, twist: 45 } }
        await gesture(page, [
            { type: 'down', id: 40, x: cx, y: cy, ...pen },
            { type: 'move', id: 40, x: cx + 6, y: cy + 4, ...pen },
        ])

        await expect(page.locator('.ts__pen')).toBeVisible()
        await waitForReading(page, async () => {
            const tile = page.locator('.tl__reading').filter({ hasText: 'Pen pressure' }).first()
            return (await tile.innerText()).includes('Yes')
        })
        await expect(page.locator('.ts__pen')).toContainText('30')
    })
})

test.describe('touch (no touch)', () => {
    test.use({ hasTouch: false, isMobile: false })

    test('unsupported state explains the missing digitiser', async ({ page }) => {
        const consoleErrors: string[] = []
        page.on('console', msg => {
            if (msg.type() === 'error') consoleErrors.push(msg.text())
        })
        page.on('pageerror', err => consoleErrors.push(err.message))

        await page.goto('/test/touch')
        // The shell owns this state: the touch capability is unavailable without
        // a digitiser, so the module itself never mounts.
        await expect(page.locator('.tp-blocked')).toBeVisible()
        await expect(page.locator('.kit-empty__body')).toContainText(/support/i)
        await expect(page.locator('.ts__surface')).toHaveCount(0)
        await expect(page.getByTestId('skip-button')).toBeVisible()

        expect(consoleErrors).toEqual([])
    })
})