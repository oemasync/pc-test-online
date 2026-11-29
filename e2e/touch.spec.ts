import { test, expect } from '@playwright/test'

/** Draws a serpentine path over the whole surface with one pointer. */
async function paintSurface(page: import('@playwright/test').Page): Promise<void> {
    const box = await page.locator('.ts__surface').boundingBox()
    if (!box) throw new Error('touch surface has no box')

    await page.evaluate(
        ({ x, y, w, h }) => {
            const el = document.querySelector('.ts__surface') as HTMLElement
            const fire = (type: string, id: number, px: number, py: number, pointerType = 'touch') =>
                el.dispatchEvent(
                    new PointerEvent(type, {
                        pointerId: id,
                        pointerType,
                        clientX: px,
                        clientY: py,
                        bubbles: true,
                        cancelable: true,
                        pressure: 0.5,
                    }),
                )
            const rows = 8
            fire('pointerdown', 1, x + 2, y + 2)
            for (let r = 0; r < rows; r += 1) {
                const yy = y + (h * (r + 0.5)) / rows
                const xStart = r % 2 === 0 ? x + 2 : x + w - 2
                const xEnd = r % 2 === 0 ? x + w - 2 : x + 2
                for (let i = 0; i <= 24; i += 1) {
                    fire('pointermove', 1, xStart + ((xEnd - xStart) * i) / 24, yy)
                }
            }
            fire('pointerup', 1, x + 2, y + h - 2)
        },
        { x: box.x, y: box.y, w: box.width, h: box.height },
    )
    await page.waitForTimeout(300)
}

test.describe('touch (hasTouch)', () => {
    test.use({ hasTouch: true })

    test('paints coverage, counts simultaneous touches and offers a pass', async ({ page }) => {
        const consoleErrors: string[] = []
        page.on('console', msg => {
            if (msg.type() === 'error') consoleErrors.push(msg.text())
        })
        page.on('pageerror', err => consoleErrors.push(err.message))

        await page.goto('/test/touch')
        const surface = page.locator('.ts__surface')
        await expect(surface).toBeVisible()

        const coverageTile = page.locator('.kit-metric').filter({ hasText: 'Coverage' }).first()
        await expect(coverageTile.locator('.kit-metric__number')).toHaveText('—')

        // Two fingers at once: the counter must read 2.
        const box = await surface.boundingBox()
        if (!box) throw new Error('surface has no box')
        await page.evaluate(
            ({ x, y }) => {
                const el = document.querySelector('.ts__surface') as HTMLElement
                const fire = (type: string, id: number, px: number, py: number) =>
                    el.dispatchEvent(
                        new PointerEvent(type, {
                            pointerId: id,
                            pointerType: 'touch',
                            clientX: px,
                            clientY: py,
                            bubbles: true,
                            cancelable: true,
                        }),
                    )
                fire('pointerdown', 11, x + 30, y + 30)
                fire('pointerdown', 22, x + 90, y + 60)
            },
            { x: box.x, y: box.y },
        )
        await expect(page.locator('.ts__counter-value')).toHaveText('2')

        await paintSurface(page)
        await expect(coverageTile.locator('.kit-metric__number')).toHaveText('100%')

        // Done unlocks the verdict suggestion; accepting it passes the test.
        await page.locator('.ts__actions').getByRole('button', { name: 'Done' }).click()
        await page.getByRole('button', { name: /Touchscreen responds everywhere/ }).click()
        await expect(page.locator('[data-testid="status-light-touch"]')).toHaveAttribute('data-status', 'passed')

        expect(consoleErrors).toEqual([])
    })

    test('precision tab records an average offset in pixels', async ({ page }) => {
        await page.goto('/test/touch')
        await page.getByRole('tab', { name: 'Precision' }).click()
        await expect(page.locator('.ts__target')).toHaveCount(9)

        const box = await page.locator('.ts__surface').boundingBox()
        if (!box) throw new Error('surface has no box')
        await page.evaluate(
            ({ x, y, w, h }) => {
                const el = document.querySelector('.ts__surface') as HTMLElement
                for (let row = 0; row < 3; row += 1) {
                    for (let col = 0; col < 3; col += 1) {
                        const px = x + w * ((col + 1) / 4) + 3
                        const py = y + h * ((row + 1) / 4)
                        el.dispatchEvent(
                            new PointerEvent('pointerdown', {
                                pointerId: 100 + row * 3 + col,
                                pointerType: 'touch',
                                clientX: px,
                                clientY: py,
                                bubbles: true,
                                cancelable: true,
                            }),
                        )
                        el.dispatchEvent(
                            new PointerEvent('pointerup', {
                                pointerId: 100 + row * 3 + col,
                                pointerType: 'touch',
                                clientX: px,
                                clientY: py,
                                bubbles: true,
                                cancelable: true,
                            }),
                        )
                    }
                }
            },
            { x: box.x, y: box.y, w: box.width, h: box.height },
        )
        await page.waitForTimeout(300)

        const precisionTile = page.locator('.kit-metric').filter({ hasText: 'Precision' }).first()
        await expect(precisionTile.locator('.kit-metric__number')).not.toHaveText('—')
        await expect(page.locator('.ts__target--hit')).toHaveCount(9)
    })
})

test.describe('touch (no touch)', () => {
    test.use({ hasTouch: false })

    test('unsupported state explains the missing digitiser', async ({ page }) => {
        const consoleErrors: string[] = []
        page.on('console', msg => {
            if (msg.type() === 'error') consoleErrors.push(msg.text())
        })
        page.on('pageerror', err => consoleErrors.push(err.message))

        await page.goto('/test/touch')
        await expect(page.locator('.kit-empty__title')).toHaveText('No touch input detected')
        await expect(page.locator('.kit-empty__body')).toContainText('zero touch points')
        await expect(page.locator('.ts__surface')).toHaveCount(0)
        await expect(page.getByTestId('skip-button')).toBeVisible()

        expect(consoleErrors).toEqual([])
    })
})