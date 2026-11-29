import { test, expect } from '@playwright/test';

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

    // Quick mode is the default; assert it rather than relying on the default.
    const mode = page.getByRole('combobox', { name: /mode/i });
    await expect(mode).toHaveValue('quick');

    await page.getByTestId('run-button').click();

    // progress advances
    await expect(page.locator('progress')).not.toHaveAttribute('value', '0', { timeout: 30_000 });
    // wait for completion: pass button enabled
    await expect(page.getByTestId('pass-button')).toBeEnabled({ timeout: 150_000 });

    // scores render
    await expect(page.getByText(/Single-thread score/i)).toBeVisible();
    await expect(page.getByText(/Verified/i)).toBeVisible();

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
    await page.getByTestId('abort-button').click();
    await expect(page.getByTestId('abort-button')).toBeDisabled();
    await expect(page.getByTestId('run-button')).toBeEnabled();

    expect(consoleErrors).toEqual([]);
});