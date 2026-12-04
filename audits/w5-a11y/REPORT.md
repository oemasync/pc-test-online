# W5 — Accessibility audit of `main`

**Verdict: the app is close to WCAG 2.2 AA clean, but it is not there.** Automated scanning
finds one real defect class (unnamed navigation links at narrow widths) on every route; manual
checks add four more. Nothing found is a blocker — no keyboard trap, no loss of content, no
unlabelled form control — but the narrow-width navigation and the 404 heading tree need fixing
before this can be called AA.

Audited `origin/main` @ `6b922dc` (merged into `audit/w5-a11y` as `7939279`), light + dark,
320 / 390 / 1280 px, Chromium via Playwright, axe-core 4.14 injected from `node_modules`.

## Method

1. `npm ci`, `npm run build` (vue-tsc + vite), `npm run preview -- --port 4203`.
2. `scripts/scan.mjs` — axe (wcag2a/2aa/21a/21aa/22a/22aa) over 16 routes × light/dark ×
   390/1280 = 64 cells → `scan-results.json`.
3. `scripts/recheck.mjs` — the same 64 cells at 390/320 plus the five manual findings, re-run
   against `6b922dc` → `recheck-results.json`.
4. `scripts/fail-pixels.mjs` — WCAG contrast measured from real screenshot pixels inside the
   label box (the dock is translucent with `backdrop-filter`, so axe's composited value is
   wrong) → `fail-label-pixels.json`.
5. `scripts/focus-probe.mjs` / `scripts/focus-cause.mjs` — `activeElement` sampled every
   100 ms (3 s) and every 20 ms (1.6 s) across three navigations, to pin down finding 3 →
   `focus-probe.json`, `focus-cause.json`.
6. `scripts/loose-ends2.mjs`, `scripts/escape-check.mjs` — lang switch, reduced motion, 320 px
   reflow, Escape from fullscreen, target sizes → `loose-ends2.json`, `escape-check.json`.
7. Screenshots in `shots/`.

Host was loaded (loadavg 95–170), so every browser run went through
`systemd-run --scope -q -p MemoryMax=8G -p MemorySwapMax=0 --nice=19`.
`prlimit --as=8589934592` was tried first and **fails**: Node's undici cannot allocate WASM
memory under that cap (`RangeError: WebAssembly.instantiate(): Out of memory`), so the
`systemd-run` fallback was used for all runs.

## Findings

### 1. Top-bar navigation links have no accessible name below 720 px — **serious**

- **WCAG:** 4.1.2 Name, Role, Value (also 2.4.4 Link Purpose)
- **Route / viewport / theme:** every route, 390 px and 320 px, light and dark
- **Where:** `src/App.vue:686-688` hides `.tabs__label`; the links themselves are
  `src/App.vue:44`, `:52`, `:60`
- **Evidence:** `recheck-results.json` (`linkName`), `scan-results.json`; axe `link-name`
  fires on all 16 routes × 2 schemes × 2 widths (64 cells, 3 nodes each)
- **Repro:** load `/` at 390 px, run axe, or inspect the three `.tabs__item` links — each has
  `textContent` "Overview"/"Tests"/"Report" but `display:none` on the label, no `aria-label`,
  no `title`, and the decorative `svg` has no `<title>`.
- **Why it is real and not an axe artefact:** at 1280 px the same links have
  `labelDisplay: block` and axe is clean, so the name genuinely disappears with the label.
- **Suggested fix:** give each `router-link` an explicit `:aria-label="t('nav.overview')"`
  (and the other two), or replace `display:none` with the project's `.visually-hidden`
  utility so the text stays in the accessibility tree.

### 2. The 404 page has no `h1` — **moderate**

- **WCAG:** 1.3.1 Info and Relationships; 2.4.6 Headings and Labels
- **Route / viewport / theme:** `/this-route-does-not-exist`, all widths, both themes
- **Where:** `src/views/NotFoundPage.vue:7-28` renders `KitEmptyState`, whose title is an
  `h3` (`src/ui/kit/KitEmptyState.vue:10`)
- **Evidence:** `recheck-results.json` (`notFound`: `h1: 0`, headings `["H3 This page doesn't exist"]`),
  `confirm-results.json`, `shots/404-light-1280.png`
- **Repro:** open a bad URL; the heading outline is a single `h3` with no `h1` above it.
- **Suggested fix:** add a visually hidden `h1` (e.g. the 404 title) above the card, or let
  `KitEmptyState` take a heading level prop and pass `1` here.

### 3. Route-change focus lands on the outgoing page's `h1`, then is lost to `<body>` — **moderate**

- **WCAG:** 2.4.3 Focus Order
- **Route / viewport / theme:** `/` → `/report` and `/` → `/test/keyboard` by keyboard,
  1280 px, light (behaviour is theme- and width-independent)
- **Where:** the watcher at `src/App.vue:312-341` is correct in intent, but it does not
  check whether the `h1` it found is still leaving. The cause is
  `<Transition name="route" mode="out-in">` at `src/App.vue:150-156` with a 200 ms leave
  transition (`--dur-2`, `src/styles/tokens.css:196`, applied at `src/App.vue:634-644`).
- **Evidence:** `focus-probe.json`, `focus-cause.json` (20 ms sampling for 1.6 s)
- **Repro:** Tab to the "Report" top-bar link and press Enter. Sampling every 20 ms:
  at t=259 ms focus is on `H1.hero__title` with `leavingAncestor: true` (the *outgoing*
  Overview `h1`); at t=716 ms the new `h1.report-page__title` is in the DOM but focus has
  fallen to `BODY`; it stays on `BODY` for the rest of the window. The watcher's retry
  budget is spent on the old heading, so it never re-fires for the new one.
- **Note:** the earlier "focus never reaches the h1" reading was a timing artefact — focus
  *does* reach an `h1`, just the wrong one. Guided-flow next/prev is unaffected
  (`nextTest` keeps focus on the new `h1`, e.g. "Gamepad Test").
- **Suggested fix (fits the existing watcher):** in `attempt()`, skip a heading that is
  inside a leaving subtree — `if (heading && !heading.closest('.route-leave-active'))`
  — and only spend a retry when the heading is absent *or* leaving. That way the budget is
  held until `report-page__title` mounts and focus lands on the incoming page.

### 4. The guided-flow step indicator is not announced — **moderate**

- **WCAG:** 4.1.3 Status Messages
- **Route / viewport / theme:** guided flow, `/test/keyboard` (step 1 of 12), 1280 px, light
- **Where:** `src/views/TestPage.vue:23-33` — `.tp-head__guided` carries no `aria-live`
  and no `role`
- **Evidence:** `recheck-results.json` (`guided`: `live: null`, `role: null`, text
  `"Guided check · 1/12 Stop guided check"`)
- **Repro:** start the full check; the step counter changes 1/12 → 2/12 with no announcement
  to a screen reader.
- **Suggested fix:** add `role="status" aria-live="polite"` to `.tp-head__guided` so each step
  change is announced without moving focus.

### 5. Breadcrumb "Overview" link is 55 × 18 px — **minor**

- **WCAG:** 2.5.8 Target Size (Minimum)
- **Route / viewport / theme:** every `/test/<module>` route, all widths, both themes
- **Where:** `src/views/TestPage.vue:8-10` (`.tp-head__crumbs a`, styled at `:289`)
- **Evidence:** `recheck-results.json` (`targets`, all three widths)
- **Repro:** measure the first breadcrumb link on any test page: 55 × 18 px, under the 24 px
  minimum in one axis.
- **Suggested fix:** add vertical padding to `.tp-head__crumbs a` (or `min-height: 24px` with
  inline-flex) so the hit area reaches 24 px without changing the visual rhythm.

### 6. "Copy value" icon-only button is 16 × 28 px — **minor**

- **WCAG:** 2.5.8 Target Size (Minimum)
- **Route / viewport / theme:** `/test/system`, all widths, both themes
- **Where:** `src/tests/system/SystemTest.vue:99-108`; the width comes from
  `src/ui/kit/KitButton.vue:121` (`--control-h-sm`, `src/styles/tokens.css:191` = 28 px)
- **Evidence:** `recheck-results.json` (`targets`), `verify-results.json`
- **Repro:** on `/test/system`, measure the copy button on any reading row: 16 × 28 px.
- **Suggested fix:** give `.kit-button--sm.kit-button--icon-only` a `min-width: 24px`
  (the height already passes), or bump `--control-h-sm` for icon-only variants.

## Checked and found clean

- **axe at 1280 px:** 0 violations on all 16 routes, light and dark (`scan-results.json`).
- **Colour contrast:** the dock "Fail" label measures **4.68 / 4.72 / 4.85:1** (light) and
  **6.05 / 6.05 / 6.33:1** (dark) at 320 / 390 / 1280 px from real pixels
  (`fail-label-pixels.json`) — all pass AA. axe's 3.73:1 at 320 px is a `backdrop-filter`
  compositing artefact, not a defect; it no longer reproduces at `6b922dc`.
- **Language switch:** `en → es` sets `<html lang="es">`, the title, `h1` and nav; survives
  reload; switching back restores `en` (`loose-ends2.json`).
- **`prefers-reduced-motion`:** 0 offenders on `/`, `/kit`, `/report`, 404 and three module
  routes — the global block at `src/styles/base.css:136-145` covers everything.
- **320 px reflow:** `scrollWidth == innerWidth` on all six routes checked, no horizontal
  document scroll (`loose-ends.json`).
- **Keyboard operation:** 14 tab stops per module at 1280 and 390 px, every stop has a visible
  focus ring and an accessible name (`manual-results.json`); skip link moves focus to
  `#main-content`; no focus traps. Route-change focus is finding 3.
- **Escape from fullscreen:** native Esc leaves fullscreen and the runner switches to its
  preview HUD with the exit button available (`escape-check.json`) — no trap.
- **Forms and live regions:** every field is labelled (language `<select>` included); two live
  regions per route (`.toast-host[role=status]`, `.visually-hidden[aria-live=polite]`);
  meters expose `aria-valuenow` and update (9 distinct values on the microphone meter).
- **Tabs:** `role=tablist/tab/tabpanel`, roving `tabindex`, arrow/Home/End keys, `aria-controls`
  resolves to a real panel (`_tabs2.mjs`).
- **Tables:** the report has no `<table>` and no pseudo-table rows in the empty state; the
  history/compare blocks are `div`s with no tabular semantics to break.

## What `e2e/a11y.spec.ts` misses

The existing spec is a good baseline but narrow:

1. **One viewport only.** `playwright.config.ts:23` uses `devices['Desktop Chrome']`
   (1280 × 720), so the 390 px and 320 px layouts — where finding 1 lives — are never scanned.
2. **No guided flow.** It visits `/`, `/summary`, `/kit`, 404 and the 12 modules; the guided
   walkthrough and its step indicator (finding 4) are untested.
3. **No manual checks.** No keyboard-only pass, no focus-order or focus-visibility assertion,
   no target-size check (findings 3, 5, 6), no reduced-motion or 320 px reflow check. The
   route-focus watcher (`src/App.vue:312-341`) is invisible to axe, so finding 3 slips past.
4. **No 404 heading assertion.** It only asserts axe is clean; axe does not flag a missing
   `h1` (finding 2).
5. **Contrast is taken on trust.** axe reports "incomplete" for translucent/blurred backdrops,
   and the spec never resolves those, so a real regression there would go unnoticed.

## Evidence index

| Path | What it holds |
| --- | --- |
| `scan-results.json` | 64-cell axe scan, light/dark × 390/1280 |
| `recheck-results.json` | the same scan at 390/320 on `6b922dc` + all five manual findings |
| `fail-label-pixels.json` | pixel-measured dock contrast, 6 cells |
| `loose-ends2.json` | lang switch, benchmark recheck |
| `loose-ends.json` | reduced motion, 320 px reflow |
| `escape-check.json` | Escape from fullscreen, 320 px icon buttons |
| `focus-probe.json` | 100 ms sampling of `activeElement` across 3 s, three navigations |
| `focus-cause.json` | 20 ms sampling proving the focused `h1` is inside `.route-leave-active` |
| `manual-results.json` | 14 tab stops per module, focus ring + names |
| `shots/` | 1280/390 px screenshots per route, both themes, 404, dock close-ups |