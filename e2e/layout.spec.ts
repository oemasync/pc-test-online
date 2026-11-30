import { test, expect } from '@playwright/test';

// The verdict dock must stay inside the main column: with an aside it ends at
// the stage's right edge and never runs under the Readings column.
for (const route of ['/test/keyboard', '/test/system']) {
    test(`dock stays in the main column on ${route}`, async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(route);
        await expect(page.getByTestId('pass-button')).toBeVisible();

        const stage = await page.locator('.tl__stage').boundingBox();
        const dock = await page.locator('.tl__dock-wrap').boundingBox();
        const aside = await page.locator('.tl__aside').count()
            ? await page.locator('.tl__aside').boundingBox()
            : null;

        expect(stage).not.toBeNull();
        expect(dock).not.toBeNull();

        // dock must not extend past the stage's right edge
        expect(dock!.x + dock!.width).toBeLessThanOrEqual(stage!.x + stage!.width + 0.5);

        // and must not intersect the aside column at all
        if (aside) {
            const overlapsX = dock!.x < aside.x + aside.width && aside.x < dock!.x + dock!.width;
            const overlapsY = dock!.y < aside.y + aside.height && aside.y < dock!.y + dock!.height;
            expect(overlapsX && overlapsY).toBe(false);
        }
    });
}

// Without an aside the dock still spans the full single column.
test('dock spans the full column when there is no aside', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/test/keyboard');
    await expect(page.getByTestId('pass-button')).toBeVisible();
    const main = await page.locator('.tl__main').boundingBox();
    const dock = await page.locator('.tl__dock-wrap').boundingBox();
    expect(main).not.toBeNull();
    expect(dock).not.toBeNull();
    expect(Math.abs(dock!.width - main!.width)).toBeLessThan(1);
});

// F6: at 390px the dock's four actions share the row, so no button may push
// past the dock's right edge (the Pass button's 104px min-width did).
test('every dock button fits inside the dock at 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/test/gamepad');
    await expect(page.getByTestId('pass-button')).toBeVisible();

    const dock = await page.locator('.tl__dock').boundingBox();
    expect(dock).not.toBeNull();
    const buttons = await page.locator('.tl__dock-actions button').all();
    expect(buttons.length).toBe(4);

    for (const button of buttons) {
        const box = await button.boundingBox();
        expect(box, `${(await button.getAttribute('data-testid')) ?? 'button'} box`).not.toBeNull();
        expect(box!.x + box!.width, `${(await button.getAttribute('data-testid')) ?? 'button'} right edge`).toBeLessThanOrEqual(dock!.x + dock!.width);
    }

    // Retest and Skip are icon-only here, so they must carry an aria-label.
    for (const id of ['retest-button', 'skip-button']) {
        const label = await page.getByTestId(id).getAttribute('aria-label');
        expect(label, `${id} aria-label`).toBeTruthy();
        expect((await page.getByTestId(id).innerText()).trim(), `${id} visible text`).toBe('');
    }
    // Fail and Pass keep their icon + label.
    for (const id of ['fail-button', 'pass-button']) {
        expect((await page.getByTestId(id).innerText()).trim(), `${id} visible text`).not.toBe('');
    }
});

// F9: at 390px the header controls must not intersect. The tab strip used to
// run 0.3px into the language control and the report icon touched the globe.
test('header controls do not intersect at 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ['/test/gamepad', '/kit']) {
        await page.goto(route);
        await expect(page.locator('.topbar')).toBeVisible();

        const boxes = await page.evaluate(() => {
            const sel = '.topbar .icon-btn, .topbar .lang, .topbar .tabs, .topbar .brand'
            return [...document.querySelectorAll(sel)].map(el => {
                const r = el.getBoundingClientRect()
                return { cls: el.getAttribute('class') ?? '', left: r.left, right: r.right, top: r.top, bottom: r.bottom }
            })
        })
        expect(boxes.length, `control count on ${route}`).toBeGreaterThanOrEqual(4)

        for (let i = 0; i < boxes.length; i += 1) {
            for (let j = i + 1; j < boxes.length; j += 1) {
                const a = boxes[i]!
                const b = boxes[j]!
                const intersects = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
                expect(intersects, `${a.cls} intersects ${b.cls} on ${route}`).toBe(false)
            }
        }
    }
});
