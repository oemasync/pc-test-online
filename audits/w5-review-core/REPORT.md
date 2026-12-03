# W5 — Independent review of `main`'s shared code

Reviewer: independent agent lane `audit/w5-review-core`
Base: `origin/main` @ `00d97ed` (branch `audit/w5-review-core`)
Scope: everything in `src/` **except** `src/tests/` (test modules belong to another lane), plus
`vite.config.ts`, `index.html`, `public/`, `scripts/`, `nginx/`, `.github/workflows`.
Method: read-only. No product, test or config file was modified. Verification = full read of every
shared source file + the project's own gate (`npm run check`, `npm run build`) + scripted locale
parity / key-resolution checks.

## Verdict

**No result-corrupting, security-relevant or data-leaking defect found in the shared code.**
Scoring, persistence, share encode/decode, history and i18n are correct as written; the two
suspicions carried into this review (`stripEnv` vs `validateEnvironment`, `compareWithPrevious`
reading the wrong history entry) are **not** defects — both are consistent (details in §Verified).

What does exist: one user-visible hang path (module chunk load failure), one blank-page path
(bootstrap rejection), a handful of floating-promise rejections, a capability-state window that
mislabels unsupported modules as available, and a set of dead code / dead CSS / test-coverage gaps.
Nothing here changes a verdict, a score or a stored result.

Gate results (this worktree, `origin/main` code, unmodified):

| step | result |
| --- | --- |
| `npm run lint` (eslint, `--max-warnings 0`) | pass |
| `npm run typecheck` (vue-tsc) | pass |
| `npm run test` (vitest) | 87/92 files pass; **14 failures, all in `src/tests/{battery,system,touch,gamepad,keyboard}`** — out of scope, other lane |
| `npm run build` (vue-tsc + vite build) | pass, `EXIT=0`, 120 precache files |

---

## Findings

### 1. bug — a module chunk that fails to load hangs the test page forever (and leaks a rejection)
`src/views/TestPage.vue:220-231` (the unguarded `await m.component()` at line 226)

The module component is imported by the page itself, not by the router, so the router's chunk-load
recovery (`isChunkLoadError` / `handleRouterError`, `src/router.ts:5-29`) never sees it.

Failure scenario: the service worker serves a cached `index.html` after a deploy (or the tester goes
offline mid-navigation). The route chunk loads, `m.component()` rejects. The watcher is `async` and
has no `try`/`catch`, so the rejection becomes an unhandled promise rejection, `component.value`
stays `null`, and the template falls through to the loading skeleton (`src/views/TestPage.vue:148-159`,
`aria-busy="true"`) — permanently. No retry, no reload, no error message; the only recovery is a
manual reload.

Suggested fix: wrap the import in `try`/`catch`; on failure reuse `isChunkLoadError()` +
`handleRouterError()` from `@/router` for the one-shot reload, and otherwise render an error
state with a retry button instead of the skeleton.

### 2. risk — `void bootstrap()` turns any start-up failure into a blank page
`src/main.ts:42`

`bootstrap()` awaits two dynamic imports (`./App.vue`, `./i18n`) and `router.isReady()`. A rejection
(chunk 404 after deploy, i18n chunk failure) is discarded by `void`: the user sees an empty document
with `class="theme-booting"` still on `<html>` and one console error. Same class of failure as #1,
one level up.

Suggested fix: `bootstrap().catch(err => { console.error(err); document.documentElement.classList.remove('theme-booting'); /* render a static fallback */ })`.

### 3. risk — every module reads "available" until capability detection resolves
`src/ui/shell/useModuleStates.ts:15-20` (`return (states && states[m.capability]) || 'available'`),
backed by `src/ui/shell/useCapabilities.ts:4-14` (`states` is `null` until a dynamic import resolves)

`stateOf()` cannot distinguish "not measured yet" from "measured, fine", so the first render of the
home page, the rail and the system map shows all 12 modules as available.

Failure scenario: a desktop with no gamepad. Before `detectCapabilities()` resolves,
`nextUp()` (`useModuleStates.ts:65-71`) returns the first non-concluded module *including the
gamepad test*, so "Start full check" (`src/views/OverviewPage.vue:530-534`) navigates straight into a
page that renders "Unavailable" and demands a skip. The rail/map also visibly flip state a frame later.

Suggested fix: add an explicit `unknown` state (or `null`) for "caps not loaded" and make `nextUp()`
return `undefined` while `states === null`; the home CTA then waits or falls back to `modules[0]`.

### 4. risk — `enter()` runs twice when `usable` flips, inflating `visits`
`src/views/TestPage.vue:236-246` (watch on `[() => route.params.id, usable]`) + `src/core/results.ts:138`

When capability detection flips `usable` from `false` to `true` while a test page is open, the watcher
fires with `id === prevId`: `leave(id)` then `enter(id)`, and `enter()` increments `visits` again.
Latent rather than visible today — `visits` is written (`results.ts:138`) and validated
(`results.ts:52`) but **read nowhere** in `src/` or `e2e/`, so no user-facing text is wrong yet.

Suggested fix: `if (prevId && prevId !== id) leave(String(prevId))`; and either drop `visits` or
display it, so the counter has an owner.

### 5. risk — floating promises escape Vue's error handling
`src/views/ReportPage.vue:801` (`void fn()` in `runFromMenu`), `:833` (`void loadFromHash()` in the
`hashchange` listener), `src/ui/TestLayout.vue:426-431` (`void router?.push(...)` inside the 700 ms
guided-advance timer), `src/views/TestPage.vue:258`, `src/views/OverviewPage.vue:533`,
`src/views/ReportPage.vue:749`

Vue catches errors thrown by template handlers, but not a promise created by `void` inside a
synchronous function or a timer/listener callback. A failing dynamic import on the report page
(`@/core/htmlReport`, `@/core/history`, `@/core/share`) or a rejected navigation therefore surfaces
as an unhandled rejection with no UI feedback — the report page simply stays as it was.

Suggested fix: `void p.catch(err => console.error(err))` at each site, or make `runFromMenu` /
`onHashChange` `async` and `await` the work.

### 6. cleanup — three components end with a stray `EOF` line
`src/ui/StatusLight.vue:65`, `src/ui/DeviceSelect.vue:35`, `src/ui/PermissionPrompt.vue:25`

Byte-verified tail: `</style>\nEOF` (no trailing newline). `npm run lint`, `vue-tsc` and `vite build`
all tolerate it today (build `EXIT=0`), so it is cosmetic — but it is plainly accidental and will
break any stricter SFC parser or a future `vue-tsc`/compiler upgrade.

Suggested fix: delete the line in all three files.

### 7. cleanup — dead rendered elements and dead CSS in the kit
- `src/ui/kit/KitSegmented.vue:11-15` renders `.kit-segmented__pill` (with `activeIndex` / `pillWidth`,
  lines 67-72) but `src/ui/kit/KitSegmented.vue:120` sets `display: none`.
- `src/ui/kit/KitTabs.vue:32-36` renders `.kit-tabs__underline`, and `:168` sets `display: none`.
- `src/ui/PermissionPrompt.vue:20-24` is an empty `.permission-prompt` rule whose class is never
  applied (the root element is `KitCallout`).

Suggested fix: delete the pill/underline markup plus the now-unused computeds, and the empty rule.

### 8. cleanup — `src/ui/StatTile.vue` is dead code (tested, never used)
Zero references anywhere in `src/` or `e2e/` outside its own file and `src/ui/StatTile.test.ts`.
It is also the only consumer of the legacy alias tokens (`--space-1`, `--space-3`, `--surface`,
`--border`, `--text-xs`, `--text-lg`, `--text-secondary`, `--leading-tight`) that exist purely as
aliases at `src/styles/tokens.css:220-245`, and `src/styles/tokens.test.ts` only checks for
self-referential cycles — it would not notice if one of those aliases stopped resolving.

Suggested fix: delete the component and its test (and then the alias block), or adopt it in the
shell so the aliases have a real consumer.

### 9. cleanup — `buildReport()` (schema 1) is dead production code
`src/core/report.ts:10-15` (`Report`) and `:26-33` (`buildReport`); only caller is
`src/core/report.test.ts:19`. It is the only place in shared code that reads `navigator.userAgent`
(the v2 path uses `getEnvironment()`), and it is still bundled.

Suggested fix: delete both, or fold the user-agent field into `buildReportV2` if it is wanted.

### 10. cleanup — `KitButton` has a ternary with identical branches
`src/ui/kit/KitButton.vue:12`: `:disabled="to ? (disabled || loading) : (disabled || loading)"`.

Suggested fix: `:disabled="disabled || loading"`.

### 11. risk — the locale parity test misses two dynamic key families it should pin
`src/i18n/locales.test.ts:73-79`

`DYNAMIC_FAMILIES` pins `capability.state` (6 members), `capability.help`, `status`, `mediaErrors`,
`shell.theme` — but **not** `capability.problem.*`, which is built at runtime in
`src/views/TestPage.vue:110` (`t(\`capability.problem.${state}\`)`), and **not**
`capability.state.unavailable`, used at `src/views/OverviewPage.vue:253`. Both are complete in
`en.json`/`es.json` today (verified), but deleting or renaming one in `es.json` fails no test and
renders the raw key in the UI — exactly the failure the file's own comment says it exists to prevent.

Suggested fix: add `'capability.problem'` and `'capability.state'` + `'unavailable'` to the pinned set.

### 12. cleanup — the kit gallery is a hardcoded-English page reachable in production
`src/router.ts:38` routes `/kit` to `src/views/KitPage.vue`, whose demo copy is literal English
(`:18-120`, e.g. `Primary`, `Default card`, `Body content with default tone.`). It is a lazy chunk,
so it is not in the entry bundle, but it is shipped, indexed by the SW precache and a11y-scanned.

Suggested fix: gate the route behind `import.meta.env.DEV`, or move the strings into the locale files.

### 13. cleanup — the 404 page's two calls to action go to the same route
`src/views/NotFoundPage.vue:13-26`: both `KitButton`s have `to="/"`.

Suggested fix: point the secondary action at `/report`, or drop one.

### 14. risk — the `devicechange` listener can reject unhandled
`src/lib/media.ts:63-66`: `void refresh()` and `addEventListener('devicechange', refresh)`, where
`refresh()` awaits `navigator.mediaDevices.enumerateDevices()` with no `try`/`catch`. If the device
list cannot be read, the rejection is unhandled and `devices` silently keeps the stale list.

Suggested fix: `try`/`catch` inside `refresh()` (set `devices.value = []` on failure).

---

## Verified clean (checked, not defects)

- **No XSS surface in shared code**: no `v-html`, `innerHTML`, `eval`, `new Function` or
  `document.write` in `src/` outside tests. `src/core/htmlReport.ts` escapes every interpolated
  value (`escapeHtml`, lines 1-9) including `t()` output, titles, notes and detail rows.
- **No `any`, no `as any`, no `<any>`** anywhere in shared `src/`. The few `as unknown as` casts
  (`results.ts:362`, `i18n/locales.test.ts:8-9`) are the documented readonly/locale seams.
- **CSP is not violated**: every `:style` in the app is a Vue binding (CSSOM, not an inline
  `style=` attribute — grep found zero static `style="` in `src/`, `index.html`, `public/`), so
  `style-src 'self'` in `nginx/security-headers.conf` is satisfied. `theme-boot.js` is `'self'`,
  the SW is `'self'` (`worker-src`), and there is no `eval`. `npm run csp-check` covers this in CI.
- **`stripEnv` / `validateEnvironment` are consistent** (the suspected mismatch is not a bug):
  `src/core/share.ts:58-63` deletes `languages` on encode and `:103` re-creates it as `[]` on
  decode, so a round-tripped report always validates.
- **`compareWithPrevious` reads the newest entry correctly**: `saveToHistory` prepends
  (`src/core/history.ts:116`), so `entries[0]` (`:146`) is the previous save.
- **Locale parity is real**: scripted flatten of `en.json`/`es.json` → identical key sets, no empty
  values, identical `{placeholder}` sets; every literal `t('…')` key in the 61 shared source files
  resolves in `en.json` (the single "miss", `mediaErrors.`, is a `'mediaErrors.' + kind`
  concatenation in `PermissionPrompt.vue`).
- **Storage keys are all namespaced** `pc-test-online:*`; nothing sensitive is stored (results,
  theme, locale, guided flag, history, chunk-reload guard). No telemetry, no outbound requests.
- **SW registration and `router.onError` are guarded** (`main.ts:44-49`, `router.ts:43-45`).
- **e2e specs are not vacuous**: `e2e/a11y.spec.ts:97-107` explicitly asserts the page mounted
  before scanning (the "both waits timed out" case), and `e2e/kit.spec.ts` asserts computed styles
  rather than mere visibility.