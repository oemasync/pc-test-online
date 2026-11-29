import { test, expect } from '@playwright/test';

test('microphone level rises with the fake mic and the test can be accepted', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/test/microphone');

    // Permission gate first: the empty state asks for access.
    const allow = page.getByTestId('allow-mic-button');
    await expect(allow).toBeVisible();
    await allow.click();

    // The main readout must show a real dBFS value, never -Infinity or NaN.
    const meter = page.locator('.level-meter__readout');
    await expect(meter).toBeVisible();
    await expect
        .poll(
            async () => {
                const text = (await meter.textContent()) ?? '';
                const match = text.match(/-?\d+(?:\.\d+)?/);
                return match ? Number(match[0]) : -Infinity;
            },
            { timeout: 20000, intervals: [100] },
        )
        .toBeGreaterThan(-60);
    await expect(meter).not.toContainText('Infinity');
    await expect(meter).not.toContainText('NaN');

    // The VU meter must actually light. A readout of -11.3 dBFS with 40 dark
    // cells is the exact bug this pins: the level prop and the lit cells have
    // to agree, and the lit colour has to differ from the unlit one.
    const lit = page.locator('.kit-meter__cell--on');
    await expect
        .poll(async () => lit.count(), { timeout: 20000, intervals: [100] })
        .toBeGreaterThanOrEqual(20);
    const litColour = await lit.first().evaluate((el) => getComputedStyle(el).backgroundColor);
    const unlitColour = await page
        .locator('.kit-meter__cell:not(.kit-meter__cell--on)')
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(litColour).not.toBe(unlitColour);

    // The scope canvas is live and labelled.
    await expect(page.locator('.scope__canvas')).toBeVisible();

    // Metrics appear in the readings panel with real values.
    const level = page.locator('.tl__reading', { hasText: 'Level' }).locator('.tl__reading-value');
    await expect(level).toBeVisible();
    const sampleRate = page
        .locator('.tl__reading', { hasText: 'Sample rate' })
        .locator('.tl__reading-value');
    await expect(sampleRate).not.toContainText('—');

    // Switching the visualisation keeps the canvas mounted.
    await page.getByRole('radio', { name: 'Waveform' }).click();
    await expect(page.locator('.scope__canvas')).toBeVisible();
    await page.getByRole('radio', { name: 'Spectrum' }).click();
    await expect(page.locator('.scope__canvas')).toBeVisible();
    await expect(page.locator('canvas')).toHaveAttribute('aria-label', /spectrum/i);

    // Recording produces a take with a timer.
    await page.getByTestId('record-button').click();
    await expect(page.getByTestId('record-timer')).toBeVisible();
    await page.waitForTimeout(1200);
    await page.getByTestId('stop-button').click();
    await expect(page.getByTestId('play-button')).toBeEnabled();

    // The fake mic is a clean beep: the module must reach the PASS suggestion
    // and the accepted status light must be 'passed'. Accepting whatever
    // verdict the page happens to show would hide real metering bugs.
    const suggestion = page.locator('.tl__suggestion-text').first();
    await expect(suggestion).toContainText(/clearly/i, { timeout: 20000 });
    await page.getByRole('button', { name: 'Accept' }).click();
    await expect(page.getByTestId('status-light-microphone')).toHaveAttribute(
        'data-status',
        'passed',
    );

    expect(errors).toEqual([]);
});

test('microphone explains a denied permission and offers a retry', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: {
                getUserMedia: () =>
                    Promise.reject(Object.assign(new Error('denied'), { name: 'NotAllowedError' })),
                enumerateDevices: () => Promise.resolve([]),
                addEventListener: () => {},
                removeEventListener: () => {},
            },
        });
    });
    await page.goto('/test/microphone');
    await page.getByTestId('allow-mic-button').click();
    await expect(page.getByText('Permission denied.', { exact: false })).toBeVisible();
    await expect(page.getByTestId('retry-mic-button')).toBeVisible();
});