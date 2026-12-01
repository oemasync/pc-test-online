import { test, expect } from '@playwright/test';

test('microphone level rises with the fake mic and the test can be accepted', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/test/microphone');

    // The SPA renders after the initial chunk evaluates; wait for the app root.
    await expect(page.getByRole('heading', { name: 'Microphone Test', exact: true })).toBeVisible();

    // Permission gate first: the empty state asks for access.
    const allow = page.getByTestId('allow-mic-button');
    await expect(allow).toBeVisible();

    // M1/M2: before a track exists the card shows a dash, not three "No"
    // badges, and clip events are not a green zero.
    await expect(page.locator('.mic__applied-empty')).toHaveText('—');
    await expect(page.locator('.mic__badges')).not.toContainText('EC No');
    await expect(page.locator('.tl__reading', { hasText: 'Clip events' })).toContainText('—');

    // M4: the reading list is guidance, not a keyboard note.
    await expect(page.locator('.mic__tips li')).toHaveCount(2);
    await expect(page.getByText('Every control works with Tab')).toHaveCount(0);

    await allow.click();

    // M3: with no level yet the readout is a bare dash — no unit on an empty value.
    await expect(page.locator('.level-meter__readout')).toHaveText('—');
    await expect(page.locator('.level-meter__readout')).not.toContainText('dBFS');

    // R8: from here the analyser is fed a deterministic gated tone instead of
    // the intermittent fake beep, so the lit-cells/readout agreement check
    // below cannot flake under load. The invariant it proves is unchanged: a
    // quiet bed at ~-60 dBFS with a -12 dBFS burst every fifth frame, so the
    // noise floor stays low, the peak clears the signal gate, and there are
    // frames above -20 dBFS to check the lit cells against.
    // Installed only now, because the M3 check above needs a real "—" first.
    await page.evaluate(() => {
        let frame = 0;
        AnalyserNode.prototype.getFloatTimeDomainData = (array: Float32Array): void => {
            const loud = frame % 5 === 0;
            frame += 1;
            const amplitude = loud ? 0.355 : 0.001414;
            for (let i = 0; i < array.length; i += 1) {
                array[i] = amplitude * Math.sin((2 * Math.PI * 997 * i) / 48000);
            }
        };
    });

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
    // cells is the exact bug this pins: the lit cells have to agree with the
    // readout, so every frame above -20 dBFS must show >= 20 lit cells.
    // The count and the colours are read in ONE evaluate: the feed is
    // deterministic now, but reading both in one frame keeps the check honest
    // about what was on screen at that instant.
    const reading = () =>
        page.evaluate(() => {
            const text = document.querySelector('.level-meter__readout')?.textContent ?? '';
            const match = text.match(/-?\d+(?:\.\d+)?/);
            const on = document.querySelector('.kit-meter__cell--on');
            const off = document.querySelector('.kit-meter__cell:not(.kit-meter__cell--on)');
            return {
                dbfs: match ? Number(match[0]) : -Infinity,
                on: document.querySelectorAll('.kit-meter__cell--on').length,
                lit: on ? getComputedStyle(on).backgroundColor : '',
                unlit: off ? getComputedStyle(off).backgroundColor : '',
            };
        });
    let loudFrames = 0;
    let darkLoudFrames = 0;
    let sameColourFrames = 0;
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
        await page.waitForTimeout(100);
        const r = await reading();
        if (r.dbfs > -20) {
            loudFrames += 1;
            if (r.on < 20) darkLoudFrames += 1;
            if (r.on > 0 && r.lit === r.unlit) sameColourFrames += 1;
        }
    }
    expect(loudFrames, 'the fake beep must produce frames above -20 dBFS').toBeGreaterThan(0);
    expect(darkLoudFrames, 'a readout above -20 dBFS must light >= 20 cells').toBe(0);
    expect(sameColourFrames, 'a lit cell must not paint the unlit colour').toBe(0);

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