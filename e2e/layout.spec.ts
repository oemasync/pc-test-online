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