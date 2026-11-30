import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

type PadButton = { pressed: boolean; touched: boolean; value: number }

interface FakePad {
    index: number
    id: string
    connected: boolean
    mapping: string
    buttons: PadButton[]
    axes: number[]
    timestamp: number
    vibrationActuator?: { playEffect: (type: string, params: Record<string, number>) => Promise<string> }
}

type PadWindow = Window & { __pad?: FakePad }

/** Installs a fake pad the test can animate; the module polls getGamepads() itself. */
async function installPad(page: Page, mapping = 'standard', rumble = true): Promise<void> {
    await page.addInitScript(
        ({ padMapping, withRumble }) => {
            const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }))
            const pad: Record<string, unknown> = {
                index: 0,
                id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)',
                connected: true,
                mapping: padMapping,
                buttons,
                axes: [0, 0, 0, 0],
                timestamp: 0,
            }
            if (withRumble) {
                pad.vibrationActuator = { playEffect: async () => 'complete' }
            }
            ;(window as unknown as { __pad: unknown }).__pad = pad
            Object.defineProperty(navigator, 'getGamepads', {
                configurable: true,
                writable: true,
                value: () => [pad],
            })
        },
        { padMapping: mapping, withRumble: rumble },
    )
}

/** Press a set of button indices, then let the polling loop observe them. */
async function drivePad(page: Page, pressed: number[], lx = 0, ly = 0): Promise<void> {
    await page.evaluate(
        ({ pressedIdx, ax, ay }) => {
            const pad = (window as PadWindow).__pad
            if (!pad) return
            pad.buttons.forEach((button, index) => {
                const isDown = pressedIdx.includes(index)
                button.pressed = isDown
                button.touched = isDown
                button.value = isDown ? 1 : 0
            })
            pad.axes = [ax, ay, 0, 0]
            pad.timestamp += 8
        },
        { pressedIdx: pressed, ax: lx, ay: ly },
    )
}

/** Wait until the polled reading satisfies the assertion, never a fixed sleep. */
async function waitForReading(page: Page, read: () => Promise<boolean>): Promise<void> {
    const deadline = Date.now() + 8000
    while (Date.now() < deadline) {
        if (await read()) return
        await page.waitForTimeout(120)
    }
    throw new Error('reading never reached the expected state')
}

test.describe('gamepad', () => {
    test('empty state explains pairing and the button-press rule', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(navigator, 'getGamepads', {
                configurable: true,
                writable: true,
                value: () => [null],
            })
        })
        await page.goto('/test/gamepad')

        await expect(page.locator('.kit-empty__title')).toHaveText('No controller detected yet.')
        await expect(page.locator('.kit-empty__body')).toContainText('Bluetooth controllers must be paired')
        await expect(page.locator('.gp__hint-ring')).toBeVisible()
        // Without a pad nothing is claimed: every reading is an em dash, never "0 / 0".
        await expect(page.locator('.tl__reading-value').filter({ hasText: '0 / 0' })).toHaveCount(0)
        await expect(page.locator('.tl__readings-list')).toContainText('—')
    })

    test('standard mapping reacts live and reports button coverage', async ({ page }) => {
        await installPad(page)
        await page.goto('/test/gamepad')

        const coverage = page.locator('.tl__reading').filter({ hasText: 'Buttons tested' }).first()
        await expect(coverage).toContainText('0 / 17')
        await expect(page.locator('svg.cv__svg')).toBeVisible()
        await expect(page.locator('.cv__tile')).toHaveCount(14)
        await expect(page.locator('.cv__cap')).toHaveCount(2)

        await drivePad(page, [0, 1, 2, 3])
        await waitForReading(page, async () => (await coverage.innerText()).includes('4 / 17'))
        await expect(page.locator('.cv__tile--active')).toHaveCount(4)
        // Releasing keeps the "already tested" mark without the pressed fill.
        await drivePad(page, [])
        await expect(page.locator('.cv__tile--tested')).toHaveCount(4)

        // Triggers are analog: the fill height tracks the value, not a boolean.
        // The bar is 18 units tall, so 0.75 fills 13.5 of them; anything above
        // half proves the height follows the value rather than snapping 0/1.
        const triggerBar = await page.locator('.cv__trigger-track').first().getAttribute('height')
        const halfBar = Number(triggerBar) / 2
        await page.evaluate(() => {
            const pad = (window as PadWindow).__pad
            if (!pad) return
            pad.buttons[6].value = 0.75
            pad.buttons[6].touched = true
        })
        await waitForReading(page, async () => {
            const height = await page.locator('.cv__trigger-fill').first().getAttribute('height')
            return Number(height) > halfBar
        })
    })

    test('stick drift above 10% raises a fail suggestion', async ({ page }) => {
        await installPad(page)
        await page.goto('/test/gamepad')

        // Rest the left stick just inside the 15% deadzone but past the 10%
        // drift threshold: that is the only state that is real drift evidence
        // (a stick held further out is indistinguishable from the user holding it).
        await page.evaluate(() => {
            const pad = (window as PadWindow).__pad
            if (!pad) return
            pad.axes = [0.12, 0, 0, 0]
        })

        const driftTile = page.locator('.tl__reading').filter({ hasText: 'Left drift' }).first()
        await waitForReading(page, async () => (await driftTile.innerText()) !== '—')
        // A 12% resting offset is past the 10% drift threshold.
        await expect(page.locator('.tl__suggestion')).toContainText('drift')

        // Accepting the suggestion is the one-click path the dock offers.
        await page.getByRole('button', { name: 'Accept' }).click()
        await expect(page.locator('.tp-head__meta')).toContainText(/fail/i)
    })

    test('generic mapping falls back to the raw button grid', async ({ page }) => {
        await installPad(page, '')
        await page.goto('/test/gamepad')

        await expect(page.locator('.gp__badges')).toContainText('Generic mapping')
        await expect(page.locator('.cv__grid')).toBeVisible()
        await expect(page.locator('svg.cv__svg')).toHaveCount(0)
        await expect(page.locator('.cv__axis')).toHaveCount(4)
    })

    test('face buttons clear the trigger bars and the labels stay legible on a phone', async ({ page }) => {
        await installPad(page)
        await page.goto('/test/gamepad')
        await expect(page.locator('svg.cv__svg')).toBeVisible()

        // Measured boxes in viewBox units: B (index 1) must not touch the RT bar.
        const clearance = await page.evaluate(() => {
            const svg = document.querySelector('svg.cv__svg')!
            const scale = svg.getBoundingClientRect().width / 640
            const box = (el: Element) => {
                const r = el.getBoundingClientRect()
                return { left: r.left / scale, right: r.right / scale, top: r.top / scale, bottom: r.bottom / scale }
            }
            const b = box(svg.querySelectorAll('.cv__face circle')[1]!)
            const rt = box(svg.querySelectorAll('.cv__trigger-track')[1]!)
            return Math.max(rt.left - b.right, b.left - rt.right, rt.top - b.bottom, b.top - rt.bottom)
        })
        expect(clearance).toBeGreaterThanOrEqual(12)

        // The bumper and trigger labels are HTML, so they keep a real pixel
        // size even when the 640-unit viewBox is scaled down to phone width.
        await page.setViewportSize({ width: 390, height: 844 })
        for (const label of ['LB', 'RB', 'LT', 'RT']) {
            const size = await page.locator('.cv__label', { hasText: label }).first().evaluate(el => parseFloat(getComputedStyle(el).fontSize))
            expect(size, `${label} font size`).toBeGreaterThanOrEqual(10)
        }
    })

    test('vibration buttons appear only when an actuator exists', async ({ page }) => {
        await installPad(page, 'standard', false)
        await page.goto('/test/gamepad')

        await page.locator('.kit-tabs__list').getByRole('tab', { name: /Vibration/ }).click()
        // No actuator: the callout says so once in plain words, and no rumble
        // buttons are offered anywhere.
        await expect(page.locator('.gp__aside .kit-callout')).toContainText(/isn't available/i)
        await expect(page.locator('.vp__buttons')).toHaveCount(0)
    })

    test('rumble plays through the actuator and reports as tested', async ({ page }) => {
        await installPad(page)
        await page.goto('/test/gamepad')

        await page.locator('.kit-tabs__list').getByRole('tab', { name: /Vibration/ }).click()
        await expect(page.locator('.vp__buttons')).toBeVisible()
        await page.locator('.vp__buttons').getByRole('button', { name: /Weak/ }).click()
        await waitForReading(page, async () => {
            const tile = page.locator('.tl__reading').filter({ hasText: 'Vibration' }).first()
            return (await tile.innerText()).includes('Yes')
        })
    })
})