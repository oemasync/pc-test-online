import { test, expect } from '@playwright/test';

test('battery readouts update from a fake battery', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', m => {
        if (m.type() === 'error') errors.push(m.text());
    });

    await page.addInitScript(() => {
        let level = 0.5;
        const listeners: Record<string, Set<() => void>> = {};
        const battery = {
            charging: true,
            chargingTime: 100,
            dischargingTime: Infinity,
            get level() {
                return level;
            },
            addEventListener(type: string, cb: () => void) {
                if (!listeners[type]) listeners[type] = new Set();
                listeners[type].add(cb);
            },
            removeEventListener(type: string, cb: () => void) {
                listeners[type]?.delete(cb);
            },
        };
        (
            window as unknown as { __battery: { setLevel: (v: number) => void } }
        ).__battery = {
            setLevel(v: number) {
                level = v;
                listeners.levelchange?.forEach(cb => cb());
            },
        };
        Object.defineProperty(navigator, 'getBattery', {
            value: async () => battery,
            configurable: true,
        });
    });

    await page.goto('/test/battery');
    await expect(page.getByTestId('battery-level')).toContainText('50');

    await page.evaluate(() =>
        (window as unknown as { __battery: { setLevel: (v: number) => void } }).__battery.setLevel(0.75)
    );
    await expect(page.getByTestId('battery-level')).toContainText('75');

    // The Readings panel reflects the level too (main removed the duplicate
    // metric grid under each page, so Readings is the single source).
    await expect(page.locator('.tl__reading-value').filter({ hasText: '75' })).toBeVisible();

    expect(errors).toEqual([]);
});

// B1: no battery (the common desktop case) is a neutral empty state, not an alarm.
test('battery with no battery shows a neutral empty state and Skip', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', m => {
        if (m.type() === 'error') errors.push(m.text());
    });

    // Real Chromium always exposes getBattery and it cannot be deleted, so stub it
    // to reject the way a desktop with no battery does.
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'getBattery', {
            configurable: true,
            value: () => Promise.reject(new Error('no battery')),
        });
    });

    await page.goto('/test/battery');
    await expect(page.getByTestId('battery-no-battery')).toBeVisible();
    await expect(page.getByText('No battery detected')).toBeVisible();
    await expect(page.getByText('This is normal on desktop PCs.')).toBeVisible();
    // No alarm copy, and no danger-toned callout for the common case.
    await expect(page.getByText('Could not read the battery.')).toHaveCount(0);
    await expect(page.locator('.kit-callout--danger')).toHaveCount(0);
    // The empty state's own primary Skip.
    await expect(page.getByTestId('no-battery-skip')).toBeVisible();
    // The dock's Skip is still there too (the empty state's primary Skip is a
    // second button with the same accessible name, so the locator names it).
    await expect(page.getByTestId('skip-button')).toBeVisible();

    expect(errors).toEqual([]);
});

// B1: a genuine API failure keeps a distinct, neutral-toned message.
test('battery API failure shows a distinct neutral message', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', m => {
        if (m.type() === 'error') errors.push(m.text());
    });

    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'getBattery', {
            configurable: true,
            value: () => Promise.reject(new TypeError('Battery API failure')),
        });
    });

    await page.goto('/test/battery');
    await expect(page.getByTestId('battery-load-error')).toBeVisible();
    await expect(page.getByText('Battery reading failed')).toBeVisible();
    // The thrown message is the detail line.
    await expect(page.getByText('Battery API failure')).toBeVisible();
    // Distinct from the no-battery state, and neutral-toned.
    await expect(page.getByTestId('battery-no-battery')).toHaveCount(0);
    await expect(page.locator('.kit-callout--danger')).toHaveCount(0);

    expect(errors).toEqual([]);
});