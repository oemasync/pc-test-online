import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Nothing may animate on load. Two things are asserted, because they fail for
 * different reasons:
 *
 * 1. The FIRST frame that paints a body already carries the final theme. This is
 *    the flash users saw: index.html used to leave data-theme unset until the
 *    module graph had run, so the body was painted with tokens.css's dark
 *    defaults for 20-60ms (longer on a cold load) before turning light.
 * 2. Once the app is mounted and two frames are painted, no colour or
 *    background CSSTransition is running. A transition here means some element
 *    changed colour after the theme-booting guard came off - the tab pills did
 *    exactly that when the guard was dropped after one frame.
 *
 * A user-initiated theme toggle is still allowed to animate; nothing here
 * touches the toggle.
 */

const ROUTES = ['/', '/kit', '/test/system'];

/**
 * U5: the Pass button is disabled on some modules, so it paints the enabled
 * (success) colour and then switches to the neutral disabled look on mount.
 * theme-boot's "animates nothing" assertion is what caught that, but it only
 * proves the absence of a running transition on the routes it visits. This
 * pins the rule itself: on a route whose Pass button is disabled, the computed
 * transition-property must not include a colour, and the disabled rule must be
 * `transition: none`. Delete the `transition: none` from TestLayout.vue and
 * this fails.
 */
const DISABLED_PASS_ROUTE = '/test/touch';

const BODY: Record<'light' | 'dark', string> = {
    light: 'rgb(9, 9, 11)',
    dark: 'rgb(250, 250, 250)',
};

/** Record the first frame that has a body, before any app code runs. */
async function recordFirstFrame(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const w = window as unknown as {
            __firstFrame?: { theme: string | null; body: string | null };
        };
        const tick = () => {
            if (!w.__firstFrame) {
                const body = document.body;
                w.__firstFrame = {
                    theme: document.documentElement.getAttribute('data-theme'),
                    body: body ? getComputedStyle(body).color : null,
                };
            }
            if (!w.__firstFrame.body) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    });
}

async function firstFrame(page: Page): Promise<{ theme: string | null; body: string | null }> {
    return page.evaluate(() => {
        const w = window as unknown as {
            __firstFrame?: { theme: string | null; body: string | null };
        };
        return w.__firstFrame ?? { theme: null, body: null };
    });
}

/** The controller's condition, verbatim: no colour/background transition runs. */
async function runningColourTransitions(page: Page): Promise<string[]> {
    return page.evaluate(() =>
        document
            .getAnimations()
            .filter(
                a => a instanceof CSSTransition && /color|background/.test(a.transitionProperty)
            )
            .map(
                a =>
                    `${(a.effect as KeyframeEffect).target?.className ?? '?'}:${a.transitionProperty}`
            )
    );
}

for (const scheme of ['light', 'dark'] as const) {
    test.describe(`theme boot ${scheme}`, () => {
        test.beforeEach(async ({ page }) => {
            await page.emulateMedia({ colorScheme: scheme });
        });

        for (const route of ROUTES) {
            test(`${route} paints the final theme and animates nothing`, async ({ page }) => {
                await recordFirstFrame(page);
                await page.goto(route);

                const first = await firstFrame(page);
                expect(first.theme, `data-theme on the first painted frame of ${route}`).toBe(
                    scheme
                );
                expect(first.body, `body colour on the first painted frame of ${route}`).toBe(
                    BODY[scheme]
                );

                // The app has mounted and the router has applied the active classes.
                await page.locator('h1').first().waitFor({ state: 'visible', timeout: 10000 });
                await page.evaluate(
                    () =>
                        new Promise<void>(r =>
                            requestAnimationFrame(() => requestAnimationFrame(() => r()))
                        )
                );

                expect(
                    await runningColourTransitions(page),
                    `colour transitions on ${route}`
                ).toEqual([]);
            });
        }
    });
}

test.describe('theme boot with a stored mode', () => {
    test('stored dark wins over a light OS and still animates nothing', async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'light' });
        await page.addInitScript(() => {
            try {
                localStorage.setItem('pc-test-online:theme', 'dark');
            } catch {
                /* storage unavailable: the OS preference would win, which is not what this case tests */
            }
        });
        await recordFirstFrame(page);
        await page.goto('/');

        const first = await firstFrame(page);
        expect(first.theme).toBe('dark');
        expect(first.body).toBe(BODY.dark);

        await page.locator('h1').first().waitFor({ state: 'visible', timeout: 10000 });
        await page.evaluate(
            () =>
                new Promise<void>(r =>
                    requestAnimationFrame(() => requestAnimationFrame(() => r()))
                )
        );
        expect(await runningColourTransitions(page)).toEqual([]);
    });
});

test.describe('U5: a disabled Pass button does not tween colour on mount', () => {
    test('the disabled Pass button resolves to transition: none', async ({ page }) => {
        // /test/touch hardcodes `:can-pass="false"`, so the dock's Pass button is
        // disabled from the first frame — exactly the case U5 is about.
        await page.goto(DISABLED_PASS_ROUTE);
        const pass = page.getByTestId('pass-button');
        await expect(pass).toBeVisible();
        await expect(pass).toBeDisabled();

        const computed = await pass.evaluate(el => {
            const s = getComputedStyle(el);
            return { property: s.transitionProperty, duration: s.transitionDuration };
        });
        // The rule under test: no colour/background may be in the transition list.
        // Without `transition: none` in TestLayout.vue this resolves to
        // `background-color, border-color, color, box-shadow, transform, opacity`.
        expect(
            computed.property,
            `transition-property of ${DISABLED_PASS_ROUTE} .tl__pass:disabled`
        ).not.toMatch(/color|background/);
        expect(computed.property).toBe('none');
        expect(computed.duration).toBe('0s');

        // and no colour transition is actually running after mount
        expect(await runningColourTransitions(page)).toEqual([]);
    });
});
