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

    // Metric tiles reflect the level too.
    await expect(page.locator('.kit-metric__number').filter({ hasText: '75' })).toBeVisible();

    expect(errors).toEqual([]);
});

test('battery unsupported shows the empty state and Skip', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', m => {
        if (m.type() === 'error') errors.push(m.text());
    });

    await page.addInitScript(() => {
        delete (Object.getPrototypeOf(navigator) as { getBattery?: unknown }).getBattery;
        delete (navigator as { getBattery?: unknown }).getBattery;
    });

    await page.goto('/test/battery');
    await expect(page.getByTestId('battery-unsupported')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();

    expect(errors).toEqual([]);
});