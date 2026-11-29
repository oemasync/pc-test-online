import { test, expect } from '@playwright/test'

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

/** Installs a fake standard-mapping pad whose buttons/axes the test can animate. */
async function installPad(page: import('@playwright/test').Page, mapping = 'standard'): Promise<void> {
    await page.addInitScript((padMapping) => {
        const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }))
        const pad = {
            index: 0,
            id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)',
            connected: true,
            mapping: padMapping,
            buttons,
            axes: [0, 0, 0, 0],
            timestamp: 0,
            vibrationActuator: { playEffect: async () => 'complete' },
        }
        ;(window as unknown as { __pad: typeof pad }).__pad = pad
        Object.defineProperty(navigator, 'getGamepads', {
            configurable: true,
            writable: true,
            value: () => [pad],
        })
        setTimeout(() => window.dispatchEvent(new Event('gamepadconnected')), 20)
    }, mapping)
}

/** Press a set of button indices and wiggle the sticks, then let the rAF poll run. */
async function drivePad(page: import('@playwright/test').Page, pressed: number[], lx = 0, ly = 0): Promise<void> {
    await page.evaluate(({ pressedIdx, ax, ay }) => {
        const pad = (window as unknown as { __pad: FakePad }).__pad
        pad.buttons.forEach((button, index) => {
            const isDown = pressedIdx.includes(index)
            button.pressed = isDown
            button.touched = isDown
            button.value = isDown ? 1 : 0
        })
        pad.axes = [ax, ay, 0, 0]
        pad.timestamp += 8
    }, { pressedIdx: pressed, ax: lx, ay: ly })
    await page.waitForTimeout(400)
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
        // No metrics are claimed without a pad.
        await expect(page.locator('.kit-metric__number').filter({ hasText: /^0 \/ 0$/ })).toHaveCount(0)
    })

    test('standard mapping reacts live and reports button coverage', async ({ page }) => {
        await installPad(page)
        await page.goto('/test/gamepad')

        await expect(page.getByText('Standard mapping')).toBeVisible()
        await expect(page.locator('svg.cv__svg')).toBeVisible()
        await expect(page.locator('.kit-metric').filter({ hasText: 'Buttons tested' }).first()).toContainText('0 / 17')

        await drivePad(page, [0, 1, 2, 3])
        await expect(page.locator('.cv__tile--active')).toHaveCount(4)
        await expect(page.locator('.cv__tile--tested')).toHaveCount(4)
        await expect(page.locator('.kit-metric').filter({ hasText: 'Buttons tested' }).first()).toContainText('4 / 17')

        // Triggers fill bottom-up with their analog value.
        await page.evaluate(() => {
            const pad = (window as unknown as { __pad: FakePad }).__pad
            pad.buttons[6].value = 0.75
            pad.buttons[6].touched = true
        })
        await page.waitForTimeout(300)
        const triggerFill = page.locator('.cv__trigger-fill').first()
        const height = await triggerFill.getAttribute('height')
        expect(Number(height)).toBeGreaterThan(80)
    })

    test('stick drift above 10% raises a fail suggestion', async ({ page }) => {
        await installPad(page)
        await page.goto('/test/gamepad')

        // Hold the left stick off-centre so the resting window records drift.
        await page.evaluate(() => {
            const pad = (window as unknown as { __pad: FakePad }).__pad
            pad.axes = [0.4, 0, 0, 0]
        })
        await page.waitForTimeout(1500)

        const driftTile = page.locator('.kit-metric').filter({ hasText: 'Left drift' }).first()
        await expect(driftTile.locator('.kit-metric__number')).not.toHaveText('—')
        await page.getByTestId('fail-button').click()
        await expect(page.locator('.tl__fail')).toBeVisible()
    })

    test('generic mapping falls back to the raw button grid', async ({ page }) => {
        await installPad(page, '')
        await page.goto('/test/gamepad')

        await expect(page.getByText('Generic mapping')).toBeVisible()
        await expect(page.locator('.cv__grid')).toBeVisible()
        await expect(page.locator('svg.cv__svg')).toHaveCount(0)
        await expect(page.locator('.cv__axis')).toHaveCount(4)
    })

    test('vibration buttons appear only when an actuator exists', async ({ page }) => {
        await page.addInitScript(() => {
            const pad = {
                index: 0,
                id: 'Pad without rumble',
                connected: true,
                mapping: 'standard',
                buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
                axes: [0, 0, 0, 0],
                timestamp: 0,
            }
            Object.defineProperty(navigator, 'getGamepads', {
                configurable: true,
                writable: true,
                value: () => [pad],
            })
            setTimeout(() => window.dispatchEvent(new Event('gamepadconnected')), 20)
        })
        await page.goto('/test/gamepad')

        await page.getByRole('radio', { name: /Vibration/ }).click()
        await expect(page.locator('.kit-callout')).toContainText('no rumble actuator')
        await expect(page.locator('.vp__buttons')).toHaveCount(0)
    })
})