import { test, expect } from '@playwright/test';

test('system spec sheet renders and reports metrics', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', m => {
        if (m.type() === 'error') errors.push(m.text());
    });

    await page.goto('/test/system');

    // Hero shows the logical core count.
    await expect(page.getByText(/Logical cores/i).first()).toBeVisible();

    // GPU renderer string appears somewhere in the spec sheet.
    await expect(
        page.locator('.rows__text').filter({ hasText: /SwiftShader|Vulkan|ANGLE|GeForce|Intel|Mali|Apple/i }).first()
    ).toBeVisible();

    // Screen size is present.
    await expect(page.getByText(/\d+x\d+/).first()).toBeVisible();

    // Feature support grid is rendered.
    await expect(page.locator('.features__item').first()).toBeVisible();

    // Metric tiles reflect the collected data (Readings list in TestLayout).
    await expect(page.locator('.tl__reading').filter({ hasText: /CPU threads/i }).locator('.tl__reading-value')).toBeVisible();

    expect(errors).toEqual([]);
});