import { test, expect } from '@playwright/test';

test('mouse module', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', msg => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', err => consoleErrors.push(err.message));

    await page.goto('/test/mouse');

    const pad = page.locator('[data-testid="mouse-surface"]');
    await expect(pad).toBeVisible();

    // live numbers come from the Readings panel, fed by the metrics prop
    const readings = page.locator('.tl__reading');
    await expect(readings.first()).toBeVisible();

    // left, middle, right buttons light up and stay tested
    await pad.click({ button: 'left' });
    await pad.click({ button: 'middle' });
    await pad.click({ button: 'right' });
    await expect(page.getByTestId('mouse-button-0')).toHaveClass(/is-tested/);
    await expect(page.getByTestId('mouse-button-1')).toHaveClass(/is-tested/);
    await expect(page.getByTestId('mouse-button-2')).toHaveClass(/is-tested/);

    // U1: the Readings row counts the two REQUIRED buttons (left, right), so
    // three clicks read 2 / 2 with one optional. Reading the tile's own class
    // again would only re-assert line 23.
    const buttonsTested = page.locator('.tl__reading').filter({
        has: page.locator('.tl__reading-label', { hasText: 'Buttons tested' }),
    });
    await expect(buttonsTested).toHaveCount(1);
    // the value and its unit render side by side, so match on the value itself
  await expect(buttonsTested.locator('.tl__reading-value')).toHaveText('2 / 2required');

    // U2: the illustration labels every part in words, and the four scroll
    // directions are a labelled legend rather than unexplained arrows.
    await expect(page.getByTestId('mouse-part-0')).toHaveText('Left');
    await expect(page.getByTestId('mouse-part-2')).toHaveText('Right');
    await expect(page.getByTestId('mouse-part-1')).toHaveText('Middle');
    await expect(page.getByTestId('mouse-scroll-up')).toBeVisible();

    // contextmenu suppressed inside the pad only
    const ctx = await pad.evaluate(el => {
        const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
        el.dispatchEvent(e);
        return e.defaultPrevented;
    });
    expect(ctx).toBe(true);

    // wheel: all four directions
    await page.mouse.move(20, 20);
    const wheelBox = await page.getByTestId('wheel-surface').boundingBox();
    expect(wheelBox).not.toBeNull();
    await page.mouse.move(wheelBox!.x + 5, wheelBox!.y + 5);
    await page.mouse.wheel(0, -100);
    await page.mouse.wheel(0, 100);
    await page.mouse.wheel(-100, 0);
    await page.mouse.wheel(100, 0);
    await expect(page.getByTestId('wheel-up')).toHaveClass(/is-tested/);
    await expect(page.getByTestId('wheel-down')).toHaveClass(/is-tested/);
    await expect(page.getByTestId('wheel-left')).toHaveClass(/is-tested/);
    await expect(page.getByTestId('wheel-right')).toHaveClass(/is-tested/);

    // polling tab: moving generates samples and a live Hz readout
    await page.getByRole('tab', { name: /Polling/i }).click();
    const samples = page.getByTestId('polling-samples');
    await expect(samples).toBeVisible();
    const samplesBefore = Number(await samples.innerText());
    const box = await pad.boundingBox();
    expect(box).not.toBeNull();
    for (let i = 0; i < 40; i += 1) {
        const a = (i / 40) * Math.PI * 2;
        await page.mouse.move(
            box!.x + box!.width / 2 + Math.cos(a) * 120,
            box!.y + box!.height / 2 + Math.sin(a) * 90
        );
    }
    await expect.poll(async () => Number(await samples.innerText())).toBeGreaterThan(samplesBefore);
    // the nearest standard rate label resolves to a real rate, never a dash
    await expect(page.getByTestId('nearest-rate')).not.toHaveText('—');

    // chatter tab: the timeline records intervals; a slow pair must NOT be chatter
    await page.getByRole('tab', { name: /Chatter/i }).click();
    const target = page.getByTestId('chatter-target');
    // The wheel events above scroll the page, and the stage is taller than a
    // 720p viewport, so bring the target into view before clicking it — the same
    // reason the drag section below scrolls its track in.
    await target.scrollIntoViewIfNeeded();
    const tb = await target.boundingBox();
    expect(tb).not.toBeNull();
    await page.mouse.click(tb!.x + tb!.width / 2, tb!.y + tb!.height / 2);
    await page.waitForTimeout(120);
    await page.mouse.click(tb!.x + tb!.width / 2, tb!.y + tb!.height / 2);
    await expect(page.getByTestId('chatter-count')).not.toHaveText('0');
    await expect(page.getByTestId('chatter-detected')).toHaveCount(0);

    // drag tab: drag the chip from A to B
    await page.getByRole('tab', { name: /Drag/i }).click();
    const chip = page.getByTestId('drag-box');
    // The stage is taller than a 720p viewport; bring the track into view first.
    await page.getByTestId('drag-track').scrollIntoViewIfNeeded();
    const cb = await chip.boundingBox();
    expect(cb).not.toBeNull();
    const slotB = await page.getByTestId('drag-slot-b').boundingBox();
    expect(slotB).not.toBeNull();
    await page.mouse.move(cb!.x + cb!.width / 2, cb!.y + cb!.height / 2);
    await page.mouse.down();
    await page.mouse.move(slotB!.x + slotB!.width / 2, slotB!.y + slotB!.height / 2, { steps: 12 });
    await page.mouse.up();
    await expect(page.getByTestId('drag-done')).toBeVisible();

    // U1: back/forward are optional and no longer need skipping to pass. The
    // skip control is only offered to silence the reminder.
    await page.getByRole('tab', { name: /Buttons/i }).click();

    // the chatter sub-test recorded an interval, so acknowledge it before passing
    const ack = page.getByTestId('ack-chatter');
    if (await ack.isVisible().catch(() => false)) await ack.click();

    await page.getByTestId('pass-button').click();
    await expect(page.getByTestId('status-light-mouse')).toHaveAttribute('data-status', 'passed');

    expect(consoleErrors).toEqual([]);
});
