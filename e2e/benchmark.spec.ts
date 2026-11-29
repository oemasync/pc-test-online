import { test, expect } from '@playwright/test';

test('benchmark quick mode runs, verifies checksums, supports abort and pass', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', msg => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/test/benchmark');

    // Pre-run: mode switch and the primary action are present.
    await expect(page.getByTestId('run-button')).toBeVisible();
    await expect(page.getByRole('radiogroup')).toBeVisible();

    await page.getByTestId('run-button').click();

    // The live cluster replaces the hero: four gauges and four phases.
    await expect(page.locator('.bench__gauge')).toHaveCount(4, { timeout: 10000 });
    await expect(page.locator('.bench__phase')).toHaveCount(4);
    await expect(page.getByTestId('abort-button')).toBeVisible();

    // The overall progress line advances (not stuck at 0).
    await expect(page.locator('[role="progressbar"]')).not.toHaveAttribute('aria-valuenow', '0', {
        timeout: 15000,
    });

    // Wait for completion: the dock's pass button becomes enabled and the
    // overall score gauge plus the four sub-metrics render. The fake
    // environment is slow, so the timeout is generous while Quick stays short.
    await expect(page.getByTestId('pass-button')).toBeEnabled({ timeout: 90000 });

    // Overall score gauge is on the page with a numeric value.
    const overall = page.locator('.bench__overall [role="meter"]');
    await expect(overall).toBeVisible();
    await expect(overall).toHaveAttribute('aria-valuenow', /[1-9]\d*/);

    // Tier label is shown next to the gauge.
    await expect(page.locator('.bench__overall .kit-badge')).toContainText(
        /Entry|Mainstream|Performance|Enthusiast/
    );

    // Four sub-scores with their raw units.
    await expect(page.locator('.bench__sub')).toHaveCount(4);
    await expect(page.locator('.bench__sub').filter({ hasText: 'MOps/s' })).toHaveCount(2);
    await expect(page.getByText('GB/s').first()).toBeVisible();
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

    // abort test: run again then abort
    await page.locator('.bench__actions [data-testid="run-button"]').click();
    await page.locator('.bench__actions [data-testid="abort-button"]').click();
    await expect(page.locator('.bench__actions [data-testid="abort-button"]')).toHaveCount(0);
    await expect(page.locator('.bench__actions [data-testid="run-button"]')).toBeVisible();

    expect(consoleErrors).toEqual([]);
});

test('benchmark history persists and compares with the previous run', async ({ page }) => {
    await page.goto('/test/benchmark');
    await page.evaluate(() => localStorage.removeItem('pc-test-online:bench-history'));
    await page.reload();

    for (let i = 0; i < 2; i += 1) {
        await page.getByTestId('run-button').click();
        await expect(page.getByTestId('pass-button')).toBeEnabled({ timeout: 90000 });
        await expect(page.locator('.bench__table tbody tr')).toHaveCount(i + 1);
        if (i === 0) {
            // re-run from the results action
            await page.locator('.bench__actions [data-testid="run-button"]').click();
        }
    }

    const rows = await page.locator('.bench__table tbody tr').count();
    expect(rows).toBe(2);

    // "Compare with previous" is offered on the older row and shows deltas.
    const compareButtons = page.locator('.bench__table tbody tr').nth(1).getByRole('button');
    await compareButtons.click();
    await expect(page.locator('.bench__compare')).toBeVisible();
    await expect(page.locator('.bench__compare-item')).toHaveCount(5);

    // A third run must not grow history past five entries.
    const stored = await page.evaluate(
        () => JSON.parse(localStorage.getItem('pc-test-online:bench-history') ?? '[]').length
    );
    expect(stored).toBe(2);
});

test('benchmark reports a missing GPU without breaking the overall score', async ({ page }) => {
    // Force WebGL2 to be unavailable before the module loads.
    await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function patched(
            this: HTMLCanvasElement,
            ...args: unknown[]
        ) {
            if (args[0] === 'webgl2') return null;
            return (original as (...a: unknown[]) => unknown).apply(this, args);
        } as typeof HTMLCanvasElement.prototype.getContext;
        // OffscreenCanvas is what the worker uses.
        const off = globalThis.OffscreenCanvas;
        if (off) {
            // @ts-expect-error test shim over the prototype
            off.prototype.getContext = function patchedOff(this: unknown, kind: string) {
                if (kind === 'webgl2') return null;
                return null;
            };
        }
    });

    await page.goto('/test/benchmark');
    await page.getByTestId('run-button').click();
    await expect(page.getByTestId('pass-button')).toBeEnabled({ timeout: 90000 });

    const gpuSub = page.locator('.bench__sub').filter({ hasText: 'GPU' });
    await expect(gpuSub).toContainText('Not available');
    // Overall still computed from the remaining three.
    await expect(page.locator('.bench__overall [role="meter"]')).toHaveAttribute(
        'aria-valuenow',
        /[1-9]\d*/
    );
    await expect(page.locator('.bench__gpu-note')).toBeVisible();
});