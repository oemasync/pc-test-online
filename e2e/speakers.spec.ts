import { test, expect } from '@playwright/test';

const ACK_KEY = 'pc-test-online:speakers:volume-ack';

test('speakers module', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
    });

    await page.goto('/test/speakers');

    // The SPA renders after the initial chunk evaluates; wait for the app root.
    await expect(page.getByRole('heading', { name: 'Speakers Test', exact: true })).toBeVisible();

    // The safety gate must be up before any sound is possible.
    await expect(page.getByTestId('lower-volume')).toBeVisible();
    await expect(page.getByTestId('play-left')).toBeDisabled();
    expect(await page.evaluate((k) => sessionStorage.getItem(k), ACK_KEY)).toBeNull();

    await page.getByTestId('ack-volume').click();
    await expect(page.getByTestId('lower-volume')).toHaveCount(0);
    await expect(page.getByTestId('play-left')).toBeEnabled();
    expect(await page.evaluate((k) => sessionStorage.getItem(k), ACK_KEY)).toBe('1');

    // Channels: each speaker plays a short scale, not a tone (U5) — left do re mi
    // fa, right so la si do — and reports it live. A scale lasts ~1.3 s, so poll
    // for the label instead of reading it once.
    await page.getByTestId('play-left').click();
    await expect
        .poll(() => page.getByTestId('channel-playing').textContent(), { timeout: 20_000 })
        .toBe('Playing left');
    await expect(page.getByTestId('channel-playing')).toHaveAttribute('aria-live', 'polite');
    await page.getByTestId('play-right').click();
    await expect
        .poll(() => page.getByTestId('channel-playing').textContent(), { timeout: 20_000 })
        .toBe('Playing right');
    // Both plays the full scale on both channels.
    await page.getByTestId('play-both').click();
    await expect
        .poll(() => page.getByTestId('channel-playing').textContent(), { timeout: 20_000 })
        .toBe('Playing both');
    // Re-pressing stops the previous scale: the label returns to idle once the
    // new one finishes, and never reports two channels at once.
    await expect(page.getByTestId('channel-playing')).not.toHaveText(/left.*right|right.*left/);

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
    // S2: the sweep track stays hidden until a sweep has run, so an idle stage
    // shows no unlabelled axis. The readout still says "Not started".
    await expect(page.getByTestId('sweep-progress')).toHaveText('Not started');
    await expect(page.getByRole('progressbar', { name: 'Sweep progress' })).toHaveCount(0);
    await page.getByTestId('play-sweep').click();
    // Once it runs, the track is labelled and carries its value.
    await expect(page.getByRole('progressbar', { name: 'Sweep progress' })).toBeVisible();
    await expect(page.getByTestId('stop-sweep')).toBeEnabled();
    await page.getByTestId('mark-low').click();
    await page.getByTestId('mark-high').click();
    await expect(page.getByTestId('audible-range')).not.toHaveText('— — —');

    // The output meter renders, labelled, once acknowledged (T1); the sample
    // rate is a Readings row carrying a real number and its unit (T3).
    await expect(page.locator('.stage__meter-label')).toHaveText('Output level');
    const sampleRate = page.locator('.tl__reading', { hasText: 'Sample rate' });
    await expect(sampleRate.locator('.tl__reading-value')).toHaveText(/\d[\d,.]*\s*Hz/);

    // The centre of the stage is a labelled icon, not a face (S3). P2: the side
    // speakers carry LEFT/RIGHT labels too, so the centre one is selected by its
    // own text rather than by being the only .listener__label.
    await expect(page.locator('.listener__label', { hasText: 'Centre' })).toHaveText('Centre');
    await expect(page.locator('.listener__label', { hasText: 'Left' })).toHaveText('Left');
    await expect(page.locator('.listener__label', { hasText: 'Right' })).toHaveText('Right');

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