# W5 — Visual polish audit of `main` (00d97ed)

Read-only audit. No product, test or config file was modified. Everything below was produced from a
production build served on port 4205 and captured with Playwright/Chromium at deviceScaleFactor 2.

## Verdict

**Not shippable as-is for a visual-polish milestone — 3 findings are user-visible and one of them
(2) prints raw i18n key paths in the UI.** The design system itself is in good shape: spacing,
radii and type come from `src/styles/tokens.css`, the focus ring is consistent, there is no
horizontal page overflow at any of the three viewports in any locale/theme, and the module shells
are structurally identical. The defects cluster in three places: the report page's definition
lists, Spanish string length, and two components that reach for `--color-text-4` (which
`tokens.css` marks as decorative-only) as a text colour.

Severity scale: **S1** user-visible breakage · **S2** clearly visible polish defect ·
**S3** minor / consistency.

## Coverage

| axis | values |
|---|---|
| routes | `/`, `/kit`, 404, `/guided`, `/report` (empty + seeded), 12 × `/test/<module>` in `idle` and `active` state, plus every reachable tab (keyboard 2, gamepad 3, microphone 3, speakers 4, display 5, touch 3) |
| viewports | 390×844, 768×1024, 1440×900 |
| themes | light, dark |
| locales | en (all viewports), es (390 + 1440) |
| captures | 340 PNG in `shots/` (23 MB, palette-quantised to 256 colours to stay under the 25 MB cap — geometry, text and colour are unaffected; only gradient smoothness is reduced) |

`shots/` naming: `<route>-<state|tabN>-<viewport>-<theme>-<locale>.png`, plus `focus-<viewport>-<n>.png`
for the keyboard focus-ring walk.

Method: every capture was measured in the DOM (overflow, clipped text, contrast, hit-target size,
computed font sizes) and then inspected by eye. Contrast is WCAG 2.1 relative-luminance, text
under 18.66 px bold / 24 px regular needs 4.5:1.

## Findings

### 1 · S2 — Report details: value collides with the next row's label
- **Where:** `/report` (seeded), 390 / 768 / 1440, light + dark, en + es
- **Evidence:** `shots/report-full-1440-dark-en.png`, `shots/report-full-1440-dark-es.png`
  (the details block reads `Keys  12Rollover  6`)
- **Cause:** `src/views/ReportPage.vue:1197-1201` — `.readings` is a 2-column grid with **no
  column gap**; each `.readings__row` is `space-between`, so column 1's right-aligned value sits
  flush against column 2's left-aligned label.
- **Fix:** add `column-gap: var(--sp-6)` to `.readings` (keep `minmax(0, 1fr)`), or drop to one
  column under 640 px.

### 2 · S1 — Keyboard rollover combo labels render as raw key paths
- **Where:** `/test/keyboard` → tab “Rollover check”, 390 / 768 / 1440, light + dark, **en + es**
- **Evidence:** `shots/test-keyboard-tab1-390-dark-en.png` — three chips read
  `tests.keyboard.rollover.combos.wasd`, `…shiftSpace`, `…qwerAsdf`
- **Cause:** `src/tests/keyboard/layout.ts:433,438,443` reference
  `tests.keyboard.rollover.combos.*`; no such object exists in
  `src/tests/keyboard/locales/en.json` or `es.json`, so vue-i18n falls back to the key path.
- **Fix:** add `rollover.combos.wasd|shiftSpace|qwerAsdf` to both locales, and extend
  `src/tests/__tests__/locale-completeness.test.ts` — its `MODULES` list is
  `['sensors', 'battery', 'system']` (line 7), so keyboard is never mounted and the leak was
  invisible to CI. Cover all twelve modules (or derive the list from the registry).

### 3 · S2 — Report counter strip wraps 3 + 1 at 390 (es)
- **Where:** `/report` (seeded), 390, es (dark + light)
- **Evidence:** `shots/report-full-390-dark-es.png` — `3 APROBADAS / 1 FALLIDAS / 1 OMITIDA` on
  row 1, `7 SIN EJECUTAR` alone on row 2, left-aligned under the first cell
- **Cause:** `src/views/ReportPage.vue:1069-1084` — `display: flex; flex-wrap: wrap` with
  `min-width: 84px` and `padding: var(--sp-2) var(--sp-5)`; four Spanish cells need ≈500 px in a
  342 px strip.
- **Fix:** `display: grid; grid-template-columns: repeat(4, minmax(0, 1fr))` and cut the inline
  padding to `var(--sp-3)` under 480 px.

### 4 · S2 — Spanish readings labels are ellipsized
- **Where:** `/test/battery` and `/test/benchmark`, 390 **and** 1440, es
- **Evidence:** `shots/test-battery-active-390-dark-es.png` (`Tiempo hasta la carg…`),
  `shots/test-benchmark-active-390-dark-es.png` (`Variación entre ejecu…`)
- **Cause:** `src/views/ReportPage.vue:1211-1218` (`.readings__label` is `nowrap` + ellipsis) with
  `src/tests/battery/locales/es.json:9,28` and `src/tests/benchmark/locales/es.json:83`.
- **Fix:** let the label wrap to two lines in the details list
  (`white-space: normal; line-height: 1.25`), or shorten the Spanish strings.

### 5 · S2 — Verdict pill is ellipsized at 768
- **Where:** `/test/microphone`, `/test/webcam`, `/test/gamepad` (any module with a suggestion),
  768, en (dark + light)
- **Evidence:** `shots/test-microphone-active-768-dark-en.png` — `Microphone picks up sound c…`
- **Cause:** `src/ui/TestLayout.vue:742-746` ellipsizes `.tl__suggestion-text`; the wrap-instead
  override only exists inside `@media (max-width: 639px)` (`src/ui/TestLayout.vue:802-834`), so
  640–1023 px ellipsizes.
- **Fix:** move the wrap rules into a `@media (max-width: 1023px)` block (or drop the ellipsis
  globally and let the pill grow).

### 6 · S2 — `--color-text-4` used as a text colour (contrast 4.04:1 dark / 2.56:1 light)
- **Where:** `/test/microphone` (VU tick labels `-60 … 0`), `/test/gamepad` → tab “Triggers”
  (`Full range`), all viewports, both themes
- **Evidence:** `shots/test-microphone-active-1440-dark-en.png`,
  `shots/test-gamepad-tab2-390-dark-en.png`
- **Cause:** `src/tests/microphone/LevelMeter.vue:140-147` and
  `src/tests/gamepad/TriggerPanel.vue:208-215` colour 11 px text with `var(--color-text-4)`, which
  `src/styles/tokens.css` documents as *decorative only (icons, rules), never body text*.
- **Fix:** use `var(--color-text-3)` for both (5.9:1 dark / 4.6:1 light).

### 7 · S3 — Keyboard key legends are hard-clipped, not ellipsized
- **Where:** `/test/keyboard`, 390 (and any width where the nav cluster is long), both themes
- **Evidence:** `shots/test-keyboard-idle-390-dark-en.png` — `PrtSc`, `ScrLk`, `Pause` lose their
  last glyph (`scrollWidth 30` vs `clientWidth 26`)
- **Cause:** `src/tests/keyboard/KeyboardBoard.vue:136-146` — `overflow: hidden; white-space: nowrap`
  with no `text-overflow`, and a comment asserting the labels always fit. They do not.
- **Fix:** shorten the legends (`Prt`, `Scr`, `Pse`) or add `text-overflow: ellipsis` and correct
  the comment.

### 8 · S3 — Icon-only “Copy value” button has a 16 × 28 hit area
- **Where:** `/test/system`, every viewport, both themes/locales
- **Evidence:** `shots/test-system-active-390-dark-en.png`
- **Cause:** `src/tests/system/SystemTest.vue:98-110` — `KitButton size="sm" icon-only` renders
  16 px wide (14 px icon + 1 px borders), under the 24 px WCAG 2.5.8 minimum.
- **Fix:** give icon-only `sm` buttons `min-inline-size: 24px; min-block-size: 24px` in the kit, or
  use `size="md"` here.

### 9 · S3 — Range inputs are 16 px tall
- **Where:** `/test/speakers` → tabs “Tone generator” / “Frequency sweep”, all viewports
- **Evidence:** `shots/test-speakers-tab2-390-dark-en.png`
- **Cause:** `src/tests/speakers/SpeakersTest.vue:1624-1627` — `.slider__input` sets only
  `width` and `accent-color`; the native track is 16 px.
- **Fix:** `min-block-size: 24px` (or `padding-block: 4px`) on `.slider__input`.

### 10 · S3 — System-map tooltip is clipped by the hero at 390
- **Where:** `/` (overview), 390, es + en
- **Evidence:** `shots/overview-390-dark-es.png` — the `Procesador` tip starts at `x = -14`
- **Cause:** `src/ui/shell/SystemMap.vue:330-347` — absolutely positioned, `left: 50%`,
  `translateX(-50%)`, `nowrap`, inside `.hero` which has `overflow: hidden`.
- **Fix:** clamp edge nodes (`left: 0` / `right: 0` for the first/last column) or render the tip in
  a portal.

### 11 · S3 — Sticky verdict dock covers scrolled content at 390
- **Where:** every `/test/<module>` at 390, both themes
- **Evidence:** `shots/test-keyboard-idle-390-dark-en.png` (layout chips slide under the dock),
  `shots/test-display-tab4-390-dark-en.png`
- **Cause:** `src/ui/TestLayout.vue:690-693` — `.tl__dock-wrap` is `position: sticky; bottom: …`
  with no matching `scroll-padding-bottom` on the scroller.
- **Fix:** add `scroll-padding-bottom: calc(var(--dock-h) + var(--sp-4))` to `.tl__stage-body`.

### 12 · S3 — Keyboard legends compute to 9–12.6 px, below the 11 px type floor
- **Where:** `/test/keyboard`, 390
- **Evidence:** `shots/test-keyboard-idle-390-dark-en.png` (9, 9.5, 10, 10.38, 10.48, 11.9, 12.5, 12.6 px all present)
- **Cause:** `src/tests/keyboard/KeyboardBoard.vue:119-126` and `:187-194` — `clamp(9px, …, 13px)`
  with a container-query middle term that lands on fractional sizes.
- **Fix:** raise the floor to `var(--fs-2xs)` (11 px) and let long legends ellipsize (see #7).

### 13 · S3 — Dead speaker components and dead locale keys
- **Where:** `src/tests/speakers/`
- **Evidence:** `ChannelTest.vue`, `ToneGenerator.vue`, `SweepTest.vue`, `ChordTest.vue`,
  `PolarityTest.vue` are imported only by their own unit tests; `SpeakersTest.vue` renders the
  panels inline. Their `channelsTitle`, `toneTitle`, `sweepTitle`, `chordTitle`, `polarityTitle`,
  `markLow`, `markHigh`, `octaves` keys exist in neither locale.
- **Fix:** delete the five components and their tests, or wire them back into `SpeakersTest.vue`.

### 14 · S3 — Report card title ellipsized in Spanish at 390
- **Where:** `/report` (seeded), 390, es
- **Evidence:** `shots/report-full-390-dark-es.png` — `Prueba de rendimie…`
- **Cause:** `src/views/ReportPage.vue:1139-1148` — `.worker__title` is `nowrap` + ellipsis.
- **Fix:** allow two lines under 480 px, or drop the title to `var(--fs-sm)` there.

## Checked and clean

- No horizontal page overflow at 390 / 768 / 1440 in any theme or locale (the only `overflowX`
  hits are 1-px decorative rules and elements clipped inside their own `overflow: hidden` box).
- Focus ring is identical everywhere: `box-shadow: 0 0 0 2px var(--color-bg), 0 0 0 4px
  var(--color-text-3)` — visible on both themes, including on the white primary button.
- Radii, spacing and type sizes come from tokens in every module shell; no raw hex colours outside
  `tokens.css`.
- English copy fits at 390 and 1440 in every module except the keyboard legends (#7).
- Empty/placeholder states (empty report, idle modules, no-gamepad, no-camera) all render real
  content, not lorem or blank cards.