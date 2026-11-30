import { test, expect } from '@playwright/test';

const ACK_KEY = 'pc-test-online:speakers:volume-ack';

test('speakers module', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
    });

    await page.goto('/test/speakers');

    // The safety gate must be up before any sound is possible.
    await expect(page.getByTestId('lower-volume')).toBeVisible();
    await expect(page.getByTestId('play-left')).toBeDisabled();
    expect(await page.evaluate((k) => sessionStorage.getItem(k), ACK_KEY)).toBeNull();

    await page.getByTestId('ack-volume').click();
    await expect(page.getByTestId('lower-volume')).toHaveCount(0);
    await expect(page.getByTestId('play-left')).toBeEnabled();
    expect(await page.evaluate((k) => sessionStorage.getItem(k), ACK_KEY)).toBe('1');

    // Channels: each speaker plays its own channel and reports it live.
    await page.getByTestId('play-left').click();
    await expect(page.getByTestId('channel-playing')).toHaveText('Playing left');
    await page.getByTestId('play-right').click();
    await expect(page.getByTestId('channel-playing')).toHaveText('Playing right');

    await page.getByTestId('heard-left').click();
    await page.getByTestId('heard-right').click();
    await expect(page.getByTestId('heard-left')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('heard-right')).toHaveAttribute('aria-pressed', 'true');

    // The pass suggestion appears in the verdict dock only once both channels
    // are confirmed, and it is accepted with one click.
    await expect(page.locator('.tl__suggestion--pass')).toBeVisible();
    await expect(page.locator('.tl__suggestion--pass')).toContainText(/both speakers/i);
    // Pass unlocks with the evidence: the dock button must not stay disabled.
    await expect(page.getByTestId('pass-button')).toBeEnabled();

    // Sweep: mark the audible band, then read it back.
    await page.getByRole('tab', { name: /sweep/i }).click();
    // The sweep track is labelled and idle before it runs (S2).
    await expect(page.getByTestId('sweep-progress')).toHaveText('Not started');
    await expect(page.getByRole('progressbar', { name: 'Sweep progress' })).toBeVisible();
    await page.getByTestId('play-sweep').click();
    await expect(page.getByTestId('stop-sweep')).toBeEnabled();
    await page.getByTestId('mark-low').click();
    await page.getByTestId('mark-high').click();
    await expect(page.getByTestId('audible-range')).not.toHaveText('— — —');

    // The output meter renders; the sample rate is a reading, not a chip (S4).
    await expect(page.locator('.stage__chip--mono')).toHaveCount(0);

    // The centre of the stage is a labelled icon, not a face (S3).
    await expect(page.locator('.listener__label')).toHaveText('Centre');

    // The aside note is a callout card, not bare floating text (S5).
    await expect(page.getByTestId('speakers-aside-note')).toBeVisible();

    // Metrics are on the page through the Readings panel, not hand-rolled tiles.
    await expect(page.locator('.tl__readings-list .tl__reading')).toHaveCount(7);

    await page.getByTestId('pass-button').click();
    await expect(page.getByTestId('status-light-speakers')).toHaveAttribute(
        'data-status',
        'passed',
    );

    expect(errors).toEqual([]);
});