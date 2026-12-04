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
    test('empty state explains pairing and offers a connect disclosure', async ({ page }) => {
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

        // G1: the empty state is not top-heavy — it carries a real disclosure
        // with the three ways to connect a pad, collapsed by default.
        const summary = page.locator('.gp__connect-summary')
        await expect(summary).toHaveText('How to connect a controller')
        await expect(page.locator('.gp__connect-list li')).toHaveCount(3)
        await expect(page.getByText('Wired USB: plug the pad in and press any button.')).toBeHidden()
        await summary.click()
        await expect(page.getByText('Wired USB: plug the pad in and press any button.')).toBeVisible()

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

    test('face buttons clear the trigger bars, sit inside the shell, and the D-pad shows four arrows', async ({ page }) => {
        await installPad(page)
        await page.goto('/test/gamepad')
        await expect(page.locator('svg.cv__svg')).toBeVisible()

        // Every face button against both trigger bars, in viewBox units.
        const report = await page.evaluate(() => {
            const svg = document.querySelector('svg.cv__svg')!
            const scale = svg.getBoundingClientRect().width / 640
            const box = (el: Element) => {
                const r = el.getBoundingClientRect()
                return { left: r.left / scale, right: r.right / scale, top: r.top / scale, bottom: r.bottom / scale }
            }
            const gap = (a: { left: number; right: number; top: number; bottom: number }, b: { left: number; right: number; top: number; bottom: number }) =>
                Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom)

            const faces = [...svg.querySelectorAll('.cv__face circle')].map(box)
            const triggers = [...svg.querySelectorAll('.cv__trigger-track')].map(box)
            const faceTrigger = Math.min(...faces.flatMap(face => triggers.map(trigger => gap(face, trigger))))

            // The shell is one path; a face button is inside it only if a ring
            // 8px outside its own radius is still filled.
            const shell = svg.querySelector('path.cv__shell') as unknown as SVGGeometryElement
            const faceCircles = [...svg.querySelectorAll('.cv__face circle')] as unknown as SVGCircleElement[]
            const ringHits = (circle: SVGCircleElement) => {
                const cx = Number(circle.getAttribute('cx'))
                const cy = Number(circle.getAttribute('cy'))
                const r = Number(circle.getAttribute('r'))
                const probe = (angle: number) => {
                    const point = svg.createSVGPoint()
                    point.x = cx + Math.cos(angle) * (r + 8)
                    point.y = cy + Math.sin(angle) * (r + 8)
                    return shell.isPointInFill(point) ? 1 : 0
                }
                const hits = Array.from({ length: 16 }, (_, i) => probe((i / 16) * Math.PI * 2))
                return hits.reduce((sum, hit) => sum + hit, 0)
            }
            const margin = Math.min(...faceCircles.map(ringHits))
            // (1a) the right stick click (button 17) is a small disc that must
            // also sit wholly inside the silhouette, not on its edge.
            const click = svg.querySelector('[data-stick-click]') as unknown as SVGCircleElement
            const clickInside = ringHits(click)

            // Each D-pad arm tile must carry a glyph whose box centre sits on it.
            const tiles = [...svg.querySelectorAll('.cv__dpad rect')].map(box)
            const arrows = [...svg.querySelectorAll('.cv__dpad path')].map(box)
            const arrowsOnTiles = arrows.filter((arrow) => {
                const cx = (arrow.left + arrow.right) / 2
                const cy = (arrow.top + arrow.bottom) / 2
                return tiles.filter(tile => cx >= tile.left && cx <= tile.right && cy >= tile.top && cy <= tile.bottom).length === 1
            }).length

            return { faceTrigger, insidePoints: margin, clickInside, arrows: arrows.length, arrowsOnTiles }
        })

        // (f) every face button clears both trigger bars by 12px or more.
        expect(report.faceTrigger, 'closest face-button to trigger-bar gap').toBeGreaterThanOrEqual(12)
        // (c) all 16 probe points around every face button stay inside the shell.
        expect(report.insidePoints, 'face buttons fully inside the shell').toBe(16)
        // (1a) the stick-click disc is inside the shell too, 8px clear of its edge.
        expect(report.clickInside, 'stick-click disc fully inside the shell').toBe(16)
        // (b) four arrows, each centred on its own arm tile.
        expect(report.arrows).toBe(4)
        expect(report.arrowsOnTiles).toBe(4)

        // The bumper and trigger labels are HTML, so they keep a real pixel
        // size even when the 640-unit viewBox is scaled down to phone width.
        await page.setViewportSize({ width: 390, height: 844 })
        for (const label of ['LB', 'RB', 'LT', 'RT']) {
            const size = await page.locator('.cv__label', { hasText: label }).first().evaluate(el => parseFloat(getComputedStyle(el).fontSize))
            expect(size, `${label} font size`).toBeGreaterThanOrEqual(10)
        }
    })

    // The deadzone control must reach the plotted position, not just the drift
    // figure: at 15% a 12% offset is inside the deadzone (centred dot), at 10%
    // it is outside and the readout must show 0.12.
    test('deadzone selector moves the plotted stick position', async ({ page }) => {
        await installPad(page)
        await page.goto('/test/gamepad')
        await expect(page.locator('svg.cv__svg')).toBeVisible()

        await page.evaluate(() => {
            const pad = (window as PadWindow).__pad
            if (!pad) return
            pad.axes = [0.12, 0, 0, 0]
        })

        const leftStick = page.locator('.sp__canvas').first()
        await waitForReading(page, async () => (await leftStick.getAttribute('aria-label'))?.includes('position 0.00, 0.00') ?? false)

        await page.locator('.kit-segmented').getByRole('radio', { name: '10%' }).click()
        await waitForReading(page, async () => (await leftStick.getAttribute('aria-label'))?.includes('position 0.12, 0.00') ?? false)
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

    test('no label box touches a button, bar or stick, at 1440px and 390px', async ({ page }) => {
        await installPad(page)
        await page.goto('/test/gamepad')
        await expect(page.locator('svg.cv__svg')).toBeVisible()

        for (const width of [1440, 390]) {
            await page.setViewportSize({ width, height: 900 })
            // The label overlay is positioned in percentages of the frame, and a
            // resize lands asynchronously: measured on the same tick the labels
            // still carry the previous width's geometry and the gap reads ~0.
            // Wait for the document to reach the new width and for two painted
            // frames instead of a fixed timeout.
            await page.waitForFunction(w => Math.abs(document.documentElement.clientWidth - w) <= 1, width)
            await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
            const report = await page.evaluate(() => {
                const labels = [...document.querySelectorAll<HTMLElement>('.cv__label')]
                // every drawn control box: face buttons, bumpers, triggers, sticks, dpad
                const controls = [
                    ...document.querySelectorAll('.cv__tile'),
                    ...document.querySelectorAll('.cv__trigger-track'),
                    ...document.querySelectorAll('.cv__well'),
                    ...document.querySelectorAll('.cv__cap'),
                ]
                const boxes = controls.map(el => el.getBoundingClientRect()).filter(b => b.width > 0 && b.height > 0)
                const gap = (a: DOMRect, b: DOMRect) =>
                    Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom)
                const parse = (value: string): [number, number, number, number] | null => {
                    const m = value.match(/rgba?\(([^)]+)\)/)
                    if (!m) return null
                    const parts = m[1]!.split(/[,\s/]+/).filter(Boolean).map(Number)
                    return [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1]
                }
                const luminance = ([r, g, b]: number[]) => {
                    const channel = (v: number) => {
                        const s = v / 255
                        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
                    }
                    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
                }
                // What is actually behind the label: labels are pointer-events:none,
                // so elementFromPoint lands on the backdrop itself.
                const backdrop = (x: number, y: number): number[] => {
                    let el = document.elementFromPoint(x, y) as HTMLElement | null
                    while (el) {
                        const p = parse(getComputedStyle(el).backgroundColor)
                        if (p && p[3] > 0.5) return p
                        el = el.parentElement
                    }
                    return [0, 0, 0]
                }
                const worst: { label: string; gap: number; contrast: number }[] = []
                for (const label of labels) {
                    const r = label.getBoundingClientRect()
                    let min = Infinity
                    for (const b of boxes) min = Math.min(min, gap(r, b))
                    const fg = parse(getComputedStyle(label).color)!
                    const bg = backdrop(r.left + r.width / 2, r.top + r.height / 2)
                    const a = luminance(fg), b2 = luminance(bg)
                    const contrast = (Math.max(a, b2) + 0.05) / (Math.min(a, b2) + 0.05)
                    worst.push({ label: label.textContent ?? '', gap: Math.round(min * 10) / 10, contrast: Math.round(contrast * 100) / 100 })
                }
                return { count: labels.length, worst }
            })
            expect(report.count, `label count at ${width}px`).toBe(4)
            for (const entry of report.worst) {
                expect(entry.gap, `${entry.label} gap at ${width}px`).toBeGreaterThanOrEqual(4)
                expect(entry.contrast, `${entry.label} contrast at ${width}px`).toBeGreaterThanOrEqual(4.5)
            }
        }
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