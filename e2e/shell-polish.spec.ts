import { test, expect } from '@playwright/test'

/**
 * U1–U4 shell behaviour that the unit tests cannot see end to end:
 *   U1 one neutral "Unavailable" pattern (pill, rail sub-label, header)
 *   U2 "Live" only while the module streams, "Idle" otherwise
 *   U3 opening a test does not mark it "In progress"
 *   U4 prev/next and "Test N of N" follow the rail's grouped order
 */

test.describe('unavailable pattern (U1)', () => {
  // /test/touch has no digitiser in this Chromium: the shell owns the state.
  test('shows one neutral Unavailable pill, rail label and Skip', async ({ page }) => {
    await page.goto('/test/touch')

    const block = page.getByTestId('module-unavailable')
    await expect(block).toBeVisible()

    // U1: the page header pill is the single neutral "Unavailable" — the
    // standalone badge above the empty state was removed (P2 8), so the
    // header pill is the only one left.
    const pill = page.getByTestId('test-status')
    await expect(pill).toHaveText('Unavailable')
    const pillClass = (await pill.getAttribute('class')) ?? ''
    expect(pillClass).not.toMatch(/danger|warning|success|info/)
    await expect(page.getByTestId('unavailable-pill')).toHaveCount(0)

    // the rail sub-label uses the same short wording
    const railSub = page.getByTestId('rail-unavailable').first()
    await expect(railSub).toHaveText('Unavailable')

    // the module's own reason text is in the empty state
    await expect(page.locator('.kit-empty__body')).toContainText(/support/i)

    // a primary Skip is the action
    await expect(page.getByTestId('skip-button')).toBeVisible()
  })

  test('the rail never truncates the Unavailable label', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/test/touch')
    const sub = page.getByTestId('rail-unavailable').first()
    await expect(sub).toBeVisible()
    const clipped = await sub.evaluate((el) => el.scrollWidth > el.clientWidth + 1)
    expect(clipped, 'rail sub-label is truncated').toBe(false)
  })
})

test.describe('live vs idle (U2)', () => {
  test('a freshly opened test is Idle, not Live', async ({ page }) => {
    await page.goto('/test/keyboard')
    await expect(page.locator('.topbar')).toBeVisible()
    await expect(page.getByTestId('idle-badge')).toBeVisible()
    await expect(page.getByTestId('readings-idle')).toBeVisible()
    await expect(page.getByTestId('live-badge')).toHaveCount(0)
    await expect(page.getByTestId('readings-live')).toHaveCount(0)
  })

  test('the stage header does not repeat the page H1', async ({ page }) => {
    await page.goto('/test/keyboard')
    const h1 = (await page.locator('h1').first().innerText()).trim()
    const stageHead = (await page.locator('.tl__stage-head').innerText()).trim()
    expect(h1.length).toBeGreaterThan(0)
    expect(stageHead).not.toContain(h1)
  })
})

test.describe('opening is not starting (U3)', () => {
  // U3: opening a test must not change its state. The transition to
  // "In progress" needs a module opt-in (one `markStarted(id)` line); until a
  // module calls it, the shell's contract is that opening alone stays
  // "Not started" — which is what this asserts end to end.
  test('the rail light and header pill stay "Not started" after opening', async ({ page }) => {
    await page.goto('/test/keyboard')
    await expect(page.locator('.topbar')).toBeVisible()
    await expect(page.locator('.test-page')).toBeVisible()

    // rail: no blue "running" ring just from opening the page
    await expect(page.getByTestId('status-light-keyboard')).toHaveAttribute(
      'data-status',
      'pending',
    )
    // header pill: Not started
    await expect(page.locator('.tl__status')).toHaveText('Not started')
  })
})

test.describe('one order everywhere (U4)', () => {
  test('prev/next follow the rail order, not the home grid', async ({ page }) => {
    await page.goto('/test/keyboard')
    await expect(page.locator('.topbar')).toBeVisible()

    // the rail's first group is Input, in this order
    const railNames = await page
      .locator('.test-rail__group')
      .first()
      .locator('.test-rail__name')
      .allInnerTexts()
    // U4: the Input group is Keyboard, Mouse, Touch (Gamepad is an extra).
    expect(railNames.length).toBeGreaterThanOrEqual(3)

    // "Test 1 of N" on the first module of the rail order
    await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test\s+1\s+of\s+\d+/)

    // The prev/next controls are links (KitButton renders a RouterLink when
    // `to` is set), so select them as links, not buttons.
    const nav = page.locator('.tp-head__nav a')

    // U4: Gamepad moved to the optional extras, so the flow's second module
    // is Mouse, not the home-grid order's second entry (battery).
    await nav.last().click()
    await expect(page).toHaveURL(/\/test\/mouse/)
    await expect(page.locator('.tp-head__crumb-current')).toHaveText(/Test\s+2\s+of\s+\d+/)

    // Previous returns to keyboard
    await nav.first().click()
    await expect(page).toHaveURL(/\/test\/keyboard/)
  })

  test('the home grid order matches the rail order', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('.topbar')).toBeVisible()
    const grid = page.locator('.tests__grid .overview__title')
    const titles = (await grid.allInnerTexts()).map((t) => t.trim())
    // U4: the first three in the grid are the Input group in rail order;
    // Gamepad is an optional extra and sits under its own heading at the end.
    expect(titles.slice(0, 3)).toEqual(['Keyboard Test', 'Mouse Test', 'Touch Test'])
  })

  // U4: System and Sensors joined Gamepad in the optional extras, so the home
  // page lists all three under "Extras (optional)", in rail order, after the
  // main grid — and none of them is part of the flow.
  test('the home page lists Gamepad, System and Sensors under Extras (optional)', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.locator('.topbar')).toBeVisible()

    const extras = page.locator('#extras .overview__title')
    await expect(extras).toHaveCount(3)
    expect((await extras.allInnerTexts()).map((t) => t.trim())).toEqual([
      'Gamepad Test',
      'System Test',
      'Sensors Test',
    ])

    // the extras section comes after the main grid, and the main grid no longer
    // holds System or Sensors (both sections use .tests__grid, so scope to the
    // main one)
    const grid = page.locator('section.tests:not(#extras) .tests__grid .overview__title')
    const gridTitles = (await grid.allInnerTexts()).map((t) => t.trim())
    expect(gridTitles).not.toContain('System Test')
    expect(gridTitles).not.toContain('Sensors Test')
    expect(gridTitles).toHaveLength(9)
  })

  test('an extra page has no "Test X of N" crumb and no prev/next', async ({ page }) => {
    for (const id of ['system', 'sensors']) {
      await page.goto(`/test/${id}`)
      await expect(page.locator('.tp-head__crumb-current')).toHaveCount(0)
      await expect(page.locator('.tp-head__nav')).toHaveCount(0)
    }
  })
})

test.describe('390px top-bar targets (U7)', () => {
  test('every top-bar control is at least 32px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/test/keyboard')
    await expect(page.locator('.topbar')).toBeVisible()

    const small = await page.evaluate(() => {
      const sel = '.topbar .icon-btn, .topbar .lang, .topbar .lang select, .topbar .tabs__item'
      return [...document.querySelectorAll(sel)]
        .map((el) => {
          const r = el.getBoundingClientRect()
          return { cls: el.getAttribute('class') ?? el.tagName, w: r.width, h: r.height }
        })
        .filter((b) => b.w > 0 && (b.w < 32 || b.h < 32))
    })
    expect(small, `controls under 32px: ${JSON.stringify(small)}`).toEqual([])
  })
})

test.describe('rail full height (U8)', () => {
  test('the rail background reaches the bottom of a tall page', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })

    // U8 was flaky: it depended on some route happening to be taller than the
    // viewport, which stopped being true once the module polish landed on main.
    // Make the page taller than the viewport here instead of hoping a route is.
    await page.goto('/test/keyboard')
    await expect(page.locator('.test-page')).toBeVisible()
    await page.evaluate(() => {
      const main = document.querySelector('.app__main')
      if (main) (main as HTMLElement).style.minHeight = '1600px'
    })

    const m = await page.evaluate(() => {
      const rail = document.querySelector('.rail')
      const r = rail?.getBoundingClientRect()
      return {
        doc: document.documentElement.scrollHeight,
        bottom: r ? r.bottom + window.scrollY : 0,
        h: r?.height ?? 0,
      }
    })

    // the test established the precondition, so this is not a route assumption
    expect(m.doc, 'the page was not made taller than the viewport').toBeGreaterThan(900)
    // the rail's background runs to the document bottom, not one viewport
    expect(m.bottom, `rail bottom ${m.bottom} vs doc ${m.doc}`).toBeGreaterThanOrEqual(m.doc - 1)
    expect(m.h).toBeGreaterThan(900)
  })
})

test.describe('404 card (N1)', () => {
  test('solid card, 404 eyebrow and a home link', async ({ page }) => {
    await page.goto('/nope')
    const card = page.locator('.notfound__card')
    await expect(card).toBeVisible()
    // solid, not dashed
    const style = await card.evaluate((el) => getComputedStyle(el).borderTopStyle)
    expect(style).toBe('solid')
    // small "404" cue
    await expect(page.locator('.notfound__eyebrow')).toHaveText('404')
    // R13: a primary home action plus a secondary "Back to report" link --
    // the two used to point at the same route. The breadcrumb also says
    // "Overview", so scope the match to the card.
    await expect(card.getByRole('link', { name: /all tests/i })).toHaveCount(1)
    await expect(card.getByRole('link', { name: /report/i })).toHaveCount(1)
  })
})

test.describe('kit page (K1–K4)', () => {
  test('no debug readout, no duplicate theme control, no eyebrows', async ({ page }) => {
    await page.goto('/kit')
    await expect(page.getByRole('heading', { level: 1, name: 'UI kit' })).toBeVisible()
    // K1: the "Active tab:" readout is gone
    await expect(page.getByText(/Active tab:/)).toHaveCount(0)
    // K4: the in-page Dark/Light segmented control is gone
    await expect(page.getByRole('radiogroup', { name: 'Theme' })).toHaveCount(0)
    // K3: no eyebrow paragraph above the section headings
    await expect(page.locator('.kit-section__eyebrow')).toHaveCount(0)
  })

  test('the empty state uses a gamepad icon, not a microphone', async ({ page }) => {
    await page.goto('/kit')
    const empty = page.locator('.kit-empty').first()
    await expect(empty).toBeVisible()
    // lucide renders <svg class="lucide lucide-gamepad-2">; the mic is gone
    await expect(empty.locator('svg.lucide-gamepad-2')).toHaveCount(1)
    await expect(empty.locator('svg.lucide-mic')).toHaveCount(0)
  })
})

test.describe('page container (K5)', () => {
  test('the kit and test pages use the shared page container', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })

    await page.goto('/kit')
    await expect(page.locator('.kit-page')).toBeVisible()
    const kit = await page.locator('.kit-page').evaluate((el) => {
      const s = getComputedStyle(el)
      return { max: s.maxWidth, pad: s.paddingLeft }
    })

    await page.goto('/test/keyboard')
    await expect(page.locator('.test-page')).toBeVisible()
    const testPage = await page.locator('.test-page').evaluate((el) => {
      const s = getComputedStyle(el)
      return { max: s.maxWidth, pad: s.paddingLeft }
    })

    // same container: same max-width and the same left padding token
    expect(testPage.max).toBe(kit.max)
    expect(testPage.pad).toBe(kit.pad)

    // and that padding is the shared --sp-6 the other pages use (24px),
    // not the 16px that put the kit content 8px left of every other page
    expect(kit.pad).toBe('24px')
  })
})

test.describe('disabled Pass (U5)', () => {
  test('a disabled Pass is neutral, not a faded success colour', async ({ page }) => {
    await page.goto('/test/gamepad')
    const pass = page.getByTestId('pass-button')
    await expect(pass).toBeDisabled()
    const bg = await pass.evaluate((el) => getComputedStyle(el).backgroundColor)
    const color = await pass.evaluate((el) => getComputedStyle(el).color)
    // neutral surface + neutral text, never the green success fill
    expect(bg).not.toMatch(/52,\s*211,\s*153/) // --color-success dark rgb
    expect(color).not.toMatch(/52,\s*211,\s*153/)
  })
})

test.describe('warning colour (K6)', () => {
  test('light theme warning is a clear amber, not rust', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto('/kit')
    await expect(page.locator('.kit-page')).toBeVisible()
    const warning = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--color-warning').trim(),
    )
    // K6 round 2: the light text tone is #AC5307 (the rust #a34708, then
    // #9a4708 and #B45309 — the last failed axe on the badge tint at
    // 4.40:1). Exact value, not a range.
    expect(warning.toLowerCase()).toBe('#ac5307')
    const hex = warning.replace('#', '')
    const r = parseInt(hex.slice(0, 2), 16)
    const g = parseInt(hex.slice(2, 4), 16)
    const b = parseInt(hex.slice(4, 6), 16)
    expect(r).toBeGreaterThan(0x90)
    expect(g).toBeGreaterThan(0x40)
    expect(b).toBeLessThan(0x20)
  })
})
test.describe('unavailable header pill (U1 / U1b)', () => {
  test('the header pill says Unavailable and the state wording appears once', async ({ page }) => {
    await page.goto('/test/touch')

    const block = page.getByTestId('module-unavailable')
    await expect(block).toBeVisible()

    // U1: the page header pill is the same neutral "Unavailable"
    const header = page.getByTestId('test-status')
    await expect(header).toHaveText('Unavailable')
    const tone = await header.getAttribute('class')
    expect(tone).not.toMatch(/kit-badge--(danger|warning|success|accent|info)/)

    // U1b: the header pill says it once (asserted above) and the block
    // itself never repeats the word — the heading names the problem and the
    // module's reason is the body text.
    const body = await block.innerText()
    expect(body.match(/Unavailable/g)?.length ?? 0).toBe(0)
    await expect(
      block.getByRole('heading', { name: /isn't available on this device/ }),
    ).toBeVisible()
    await expect(block.getByText(/does not support the required API/)).toBeVisible()
    expect(body).not.toContain('Not supported in this browser')
  })
})

test.describe('kit page (KIT)', () => {
  test('badge rows have a gap and the live signal meter fills its row', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/kit')

    // the two badge rows sit in a stack: a real vertical gap between them
    const rows = page
      .locator('.kit-section')
      .filter({ hasText: 'Badges' })
      .locator('.kit-page__row')
    await expect(rows).toHaveCount(2)
    const a = await rows.nth(0).boundingBox()
    const b = await rows.nth(1).boundingBox()
    expect(b!.y - (a!.y + a!.height)).toBeGreaterThanOrEqual(8)

    // the live signal meter is a block that fills the row, not a 32px stub
    const meter = page.locator('.kit-page__row--fill .kit-meter').first()
    const box = await meter.boundingBox()
    expect(box!.width).toBeGreaterThan(200)

    // the mono sample uses a plain hyphen: no collision with the "1"
    const mono = await page.locator('.kit-page__mono').innerText()
    expect(mono).toBe('-12.4 dBFS')
  })

  test('the mobile gutter is 16px, like the rest of the app', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/kit')
    await expect(page.locator('.kit-page')).toBeVisible()
    const pad = await page.locator('.kit-page').evaluate((el) => getComputedStyle(el).paddingLeft)
    expect(pad).toBe('16px')
  })
})

test.describe('tabs at narrow widths (TABS)', () => {
  test('the row scrolls with a faded edge instead of clipping a label', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/test/display')
    const list = page.locator('.kit-tabs__list').first()
    await expect(list).toBeVisible()

    // The edge fade is an overlay painted from the surface colour, so it
    // only exists while the row actually overflows (and it must not be a
    // hard clip: the overlay has to be a real gradient).
    const dims = await list.evaluate((el) => {
      const after = getComputedStyle(el, '::after')
      return {
        scroll: el.scrollWidth,
        client: el.clientWidth,
        content: after.content,
        image: after.backgroundImage,
        width: parseFloat(after.width),
      }
    })
    expect(dims.scroll).toBeGreaterThan(dims.client)
    expect(dims.content).not.toBe('none')
    expect(dims.image).toContain('linear-gradient')
    expect(dims.width).toBeGreaterThanOrEqual(24)

    // the keyboard scrolls the focused tab into view, so no tab is stranded
    await page.locator('.kit-tabs__tab[aria-selected="true"]').focus()
    await page.keyboard.press('End')
    await expect(page.locator('.kit-tabs__tab[aria-selected="true"]')).toHaveText(/./)
    expect(await list.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)

    // every tab is reachable: scroll it into view and click the last one
    const last = page.locator('.kit-tabs__tab').last()
    const label = (await last.innerText()).trim()
    await last.scrollIntoViewIfNeeded()
    await last.click()
    await expect(page.locator('.kit-tabs__tab[aria-selected="true"]')).toHaveText(label)
  })
})

test.describe('404 container (404)', () => {
  test('the card starts at the same x as the other pages', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/nope')
    await expect(page.locator('.notfound__card')).toBeVisible()
    const cardX = (await page.locator('.notfound__card').boundingBox())!.x

    await page.goto('/kit')
    await expect(page.locator('.kit-page')).toBeVisible()
    const kitX = (await page.locator('.kit-page').boundingBox())!.x
    const kitPad = await page
      .locator('.kit-page')
      .evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft))

    expect(Math.abs(cardX - (kitX + kitPad))).toBeLessThanOrEqual(1)
  })
})

test.describe('wrapping chip (CHIP)', () => {
  test('no kit badge spills its text at 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    for (const route of ['/test/keyboard', '/test/touch', '/test/display', '/kit']) {
      await page.goto(route)
      await expect(page.locator('.test-page, .kit-page')).toBeVisible()
      const spilling = await page.locator('.kit-badge').evaluateAll((els) =>
        els
          .map((el) => ({
            t: (el.textContent ?? '').trim().slice(0, 24),
            sh: el.scrollHeight,
            ch: el.clientHeight,
          }))
          .filter((m) => m.sh > m.ch + 1),
      )
      expect(spilling, `badges spilling on ${route}`).toEqual([])
    }
  })
})
