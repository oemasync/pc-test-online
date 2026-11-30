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

test('battery unsupported shows the empty state and Skip', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', m => {
        if (m.type() === 'error') errors.push(m.text());
    });

    // Real Chromium always exposes getBattery and it cannot be deleted, so
    // stub it to reject to exercise the error path the unsupported state
    // shares (loadError callout + Skip).
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'getBattery', {
            configurable: true,
            value: () => Promise.reject(new Error('no battery')),
        });
    });

    await page.goto('/test/battery');
    await expect(page.getByTestId('battery-unsupported')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();

    expect(errors).toEqual([]);
});