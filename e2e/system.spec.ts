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

    // Y1: Readings is a four-row summary (CPU threads, Memory, GPU, Browser).
    await expect(page.locator('.tl__reading')).toHaveCount(4);
    await expect(page.locator('.tl__reading').filter({ hasText: /CPU threads/i }).locator('.tl__reading-value')).toBeVisible();

    expect(errors).toEqual([]);
});

// Y2: no Readings value is painted info-blue; every one is the normal text colour.
test('system readings use the normal text colour', async ({ page }) => {
    await page.goto('/test/system');
    await expect(page.locator('.tl__reading')).toHaveCount(4);
    const colours = await page.locator('.tl__reading-value').evaluateAll(nodes =>
        nodes.map(n => getComputedStyle(n).color),
    );
    const body = await page.evaluate(
        () => getComputedStyle(document.body).color,
    );
    for (const c of colours) expect(c).toBe(body);
});

// Y3 + Y4: the battery feature reads as an available API, and the gamut as sRGB.
test('system feature and gamut wording', async ({ page }) => {
    await page.goto('/test/system');

    const battery = page.locator('.features__item').filter({ hasText: /^Battery/ });
    // The name and the badge are separate nodes, so the item's text is
    // "BatteryAvailable"; match the badge's own text.
    await expect(battery).toContainText('Available');
    await expect(battery).not.toContainText('Supported');

    const gamut = page.locator('.rows__row').filter({ hasText: /Color gamut/i });
    await expect(gamut).toContainText('sRGB');
    await expect(gamut).not.toContainText('srgb');
});

// Y6: "Copy all as text" is a secondary button in the stage toolbar row.
test('system copy-all is a secondary stage action', async ({ page }) => {
    await page.goto('/test/system');
    const btn = page.getByTestId('copy-all');
    await expect(btn).toBeVisible();
    await expect(btn).toHaveClass(/kit-button--secondary/);
    await expect(page.locator('.stage__hero')).toBeVisible();
});