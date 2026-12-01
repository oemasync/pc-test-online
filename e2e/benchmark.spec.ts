import { test, expect } from '@playwright/test';

// WebGL is disabled for this whole file: the "no GPU" case is a real browser
// state (OffscreenCanvas.getContext('webgl2') returns null) and the other two
// tests do not depend on the GPU phase. launchOptions cannot be scoped to a
// describe group, so it is set once here.
test.use({
    launchOptions: {
        // --disable-gpu + --disable-software-rasterizer is the combination that
        // actually makes OffscreenCanvas.getContext('webgl2') return null.
        args: [
            '--disable-gpu',
            '--disable-software-rasterizer',
            '--use-fake-device-for-media-stream',
            '--use-fake-ui-for-media-stream',
        ],
    },
});

test('benchmark quick mode runs, verifies checksums, supports abort and pass', async ({ page }) => {
    // The benchmark is a real CPU workload: on a loaded host a quick run takes
    // 20-70 s (measured), so the budget must cover a full run plus the abort
    // step. Playwright's default 30 s test timeout fired before the later
    // assertions, and 120 s was still consumed by the first run alone.
    test.setTimeout(180_000);

    const consoleErrors: string[] = [];
    page.on('console', msg => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/test/benchmark');

    // Pre-run: mode switch and the primary action are present. The first paint
    // waits on the module chunk plus hydration, which on a loaded CI host can
    // exceed Playwright's 5 s default, so this one assertion gets a budget.
    await expect(page.getByTestId('run-button')).toBeVisible({ timeout: 60000 });
    await expect(page.getByRole('radiogroup').first()).toBeVisible();

    await page.getByTestId('run-button').click();

    // The live cluster replaces the hero: four gauges and four phases.
    await expect(page.locator('.bench__gauge')).toHaveCount(4, { timeout: 10000 });
    await expect(page.locator('.bench__phase')).toHaveCount(4);
    // Exactly one Abort control (the toolbar one is the same state, not a second button).
    await expect(page.getByTestId('abort-button')).toHaveCount(1);
    await expect(page.getByTestId('abort-button')).toBeVisible();

    // The overall progress line advances (not stuck at 0).
    await expect(page.locator('.bench__bar')).not.toHaveAttribute('aria-valuenow', '0', {
        timeout: 20000,
    });

    // Wait for completion: the dock's pass button becomes enabled and the
    // overall score gauge plus the four sub-metrics render. The fake
    // environment is slow, so the timeout is generous while Quick stays short.
    await expect(page.getByTestId('pass-button')).toBeEnabled({ timeout: 90000 });

    // Overall score gauge is on the page with a numeric value.
    const overall = page.locator('.bench__overall [role="meter"]');
    await expect(overall).toBeVisible();
    // The gauge sweeps up to its value, so poll instead of reading first paint.
    await expect
        .poll(() => overall.getAttribute('aria-valuenow'), { timeout: 30000 })
        .toMatch(/[1-9]\d*/);

    // Tier label is shown next to the gauge.
    await expect(page.locator('.bench__overall .kit-badge')).toContainText(
        /Entry|Mainstream|Performance|Enthusiast/
    );

    // Four sub-scores with their raw units.
    await expect(page.locator('.bench__sub')).toHaveCount(4);
    await expect(page.locator('.bench__sub').filter({ hasText: 'MOps/s' })).toHaveCount(2);
    // Scope to the result cards: the overall gauge also renders a hidden
    // "Memory bandwidth: … GB/s" label, and an unscoped getByText matched it.
    await expect(page.locator('.bench__sub').filter({ hasText: 'GB/s' }).first()).toBeVisible();
    await expect(page.locator('.bench__sub-spread').first()).toContainText('±');

    // Readings panel carries the module metrics.
    await expect(page.locator('.tl__reading')).toHaveCount(8, { timeout: 10000 });

    // History table recorded this run.
    await expect(page.locator('.bench__table tbody tr')).toHaveCount(1);

    // pass the completed run
    await page.getByTestId('pass-button').click();
    await expect(page.getByTestId('status-light-benchmark')).toHaveAttribute(
        'data-status',
        'passed'
    );

    // abort test: run again then abort (wait for the layout to settle after the
    // results table appears, otherwise the click waits on a moving target)
    await expect(page.getByTestId('run-button')).toBeEnabled({ timeout: 30_000 });
    await page.getByTestId('run-button').click();
    // Force: the abort control is only on screen for the run's duration, and
    // Playwright's stability wait can outlast a Quick run on a loaded host
    // (the button then detaches when the run completes and the hero returns).
    await page.getByTestId('abort-button').click({ force: true });
    await expect(page.getByTestId('abort-button')).toHaveCount(0);
    // After an abort the hero returns, so the run button is the hero one.
    await expect(page.getByTestId('run-button')).toBeVisible();

    expect(consoleErrors).toEqual([]);
});

test('benchmark history persists and compares with the previous run', async ({ page }) => {
    test.setTimeout(240000);
    // Two earlier runs are seeded so the table, the trend line and the compare
    // action have something to show; the third row comes from a real run below.
    await page.addInitScript(() => {
        const now = Date.now();
        const mk = (at: number, overall: number) => ({
            at,
            mode: 'quick',
            overall,
            cpuSingle: overall - 5,
            cpuMulti: overall + 3,
            memory: overall - 2,
            gpu: overall + 1,
            stability: 2.5,
        });
        localStorage.setItem(
            'pc-test-online:bench-history',
            JSON.stringify([mk(now - 3_600_000, 41), mk(now - 7_200_000, 33)])
        );
    });

    await page.goto('/test/benchmark');
    // First paint waits on hydration, which on a loaded host exceeds 5 s.
    await expect(page.locator('.bench__table tbody tr')).toHaveCount(2, { timeout: 30000 });

    // A real run prepends a third row.
    await page.getByTestId('run-button').click();
    await expect(page.getByTestId('pass-button')).toBeEnabled({ timeout: 120000 });
    await expect(page.locator('.bench__table tbody tr')).toHaveCount(3);

    // The newest row is highlighted and carries a delta against the previous run.
    const newest = page.locator('.bench__table tbody tr').first();
    await expect(newest).toHaveClass(/bench__row--current/);
    await expect(newest.locator('.bench__change .bench__delta')).not.toBeEmpty();

    // One trend chart for the whole history, above the table (not per row).
    await expect(page.locator('.bench__trend .kit-sparkline')).toHaveCount(1);
    await expect(page.locator('.bench__table .kit-sparkline')).toHaveCount(0);

    // "Compare with previous" on the middle row shows five per-sub-score deltas.
    await page.locator('.bench__table tbody tr').nth(1).getByRole('button').click();
    await expect(page.locator('.bench__compare')).toBeVisible();
    await expect(page.locator('.bench__compare-item')).toHaveCount(5);

    // History is capped at five and persisted.
    const stored = await page.evaluate(
        () => JSON.parse(localStorage.getItem('pc-test-online:bench-history') ?? '[]').length
    );
    expect(stored).toBe(3);
});

test('benchmark reports a missing GPU without breaking the overall score', async ({ page }) => {
    test.setTimeout(180000);
    await page.goto('/test/benchmark');
    await page.getByTestId('run-button').click();
    await expect(page.getByTestId('pass-button')).toBeEnabled({ timeout: 120000 });

    const gpuSub = page.locator('.bench__sub').filter({ hasText: 'GPU' });
    await expect(gpuSub).toContainText('Not available');
    // Overall is still computed, from the remaining three phases. The gauge
    // fills in on the frame after the result lands, so poll for a real value
    // rather than reading the first paint.
    await expect
        .poll(
            () => page.locator('.bench__overall [role="meter"]').getAttribute('aria-valuenow'),
            { timeout: 30000 }
        )
        .toMatch(/[1-9]\d*/);
    await expect(page.locator('.bench__gpu-note')).toBeVisible();
});
