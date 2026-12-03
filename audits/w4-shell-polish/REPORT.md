# Audit: rebuild/w4-shell-polish (8411b66)

Read-only audit of the w4 shell-polish lane ahead of rebuild/v2 integration. Audit branch:
`audit/w4-shell-polish`. No lane code was modified.

## Verdict

**READY for v2 integration.** 8 findings, none blocking. Typecheck, lint and the full unit suite are
green on this branch.

## Base used

`origin/rebuild/w4-home-report` (08a5755). Verified an ancestor of `origin/rebuild/w4-shell-polish`
with `git merge-base --is-ancestor`.

```
32 files changed, 1351 insertions(+), 209 deletions(-)
```

## What changed

| Area                                       | Change                                                                                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/core/order.ts` (new)                  | `CATEGORY_ORDER` + `groupModules` / `orderedModules` — one module sequence for rail, grid, prev/next and the "Test N of N" counter.        |
| `src/core/registry.ts`                     | `getTestModules()` now returns `orderedModules(validated)`.                                                                                |
| `src/core/results.ts`                      | `enter()` no longer sets `running`; new `markStarted()`, `setLive()`, `isLive()`. `reset()` clears both new sets.                          |
| `src/core/types.ts`                        | `ModuleCategory` extracted as a named union.                                                                                               |
| `src/ui/TestLayout.vue`                    | Live/Idle badges, `help` slot wrapped in `KitCallout`, cancellable guided-advance timer, disabled-Pass neutral styling.                    |
| `src/ui/kit/*`                             | `KitBadge` grows with wrapped text; `KitTabs` scrolls with a faded edge; gauge/meter/ring/sparkline warning tone → `--color-warning-fill`. |
| `src/views/KitPage.vue`                    | Debug readout, duplicate theme control and section eyebrows removed; shared page container; meter fills its row.                           |
| `src/views/NotFoundPage.vue`               | Solid card, `404` eyebrow, second "Back to overview" action, shared container.                                                             |
| `src/views/TestPage.vue`                   | One neutral "Unavailable" pattern (header pill + block), shared container.                                                                 |
| `src/styles/tokens.css`                    | Light `--color-warning` → `#ac5307`; new `--color-warning-fill` graphic tone.                                                              |
| `src/App.vue`                              | Typed `AppLocale`; 32px top-bar targets at 390px; rail stretches to document bottom.                                                       |
| `e2e/shell-polish.spec.ts` (new)           | 381 lines covering U1–U8, N1, K1–K6, TABS, KIT, 404, CHIP.                                                                                 |
| `e2e/a11y.spec.ts`                         | V4: assert the page actually mounted before scanning.                                                                                      |
| `scripts/size-check.mjs`, `vite.config.ts` | Comment-only.                                                                                                                              |

## Commands run

`npm ci` was required first: `node_modules` existed but was incomplete (153 packages, no
`lucide-vue-next`, no `globals`), so the first typecheck/lint run failed on module resolution rather
than on lane code.

```
$ npm run typecheck
> pc-test-online@0.1.0 typecheck
> vue-tsc --noEmit
TYPECHECK_EXIT=0

$ npm run lint
> pc-test-online@0.1.0 lint
> eslint . --max-warnings 0
LINT_EXIT=0
```

Full unit suite (run for claim verification, not required by the brief):

```
 Test Files  92 passed (92)
      Tests  1107 passed (1107)
   Duration  24.46s
VITEST_EXIT=0
```

Re-run after the audit moved into its own worktree
(`/reiki/projects/pc-test-online.worktrees/audit-w4-shell-polish`, same commit 2ff5418, `npm ci`
exit 0): `TYPECHECK_EXIT=0`, `LINT_EXIT=0`. The shared checkout `/reiki/projects/pc-test-online` is
back on `rebuild/foundation` and was not touched by this audit beyond the branch switch.

## Findings

1. **U5 "must not tween colour on mount" has no test.** Commit 648f465 claims it;
   `e2e/shell-polish.spec.ts:239` (U5) asserts only computed `background-color` / `color`, never
   `transition-property`. `e2e/theme-boot.spec.ts:21` covers `['/', '/kit', '/test/system']` — no
   route with a disabled Pass. The `transition: none` rule at `src/ui/TestLayout.vue:779` is
   unproven.

2. **`capability.problem.*` is a runtime key family that is not pinned.**
   `src/views/TestPage.vue:119` builds `capability.problem.${state}` at runtime, but
   `DYNAMIC_FAMILIES` in `src/i18n/locales.test.ts:73` lists only `capability.state`,
   `capability.help`, `status`, `mediaErrors`, `shell.theme`. A future locale cleanup can drop one
   of the six members silently.

3. **Dead exports in `useModuleStates`.** `liveOf` (`src/ui/shell/useModuleStates.ts:31`) and
   `started` (:36) are returned (:73) but have zero consumers anywhere in `src` or `e2e`. The docs
   describe the opt-in path as `setLive` / `markStarted` directly, so these wrappers are speculative
   surface.

4. **`--color-warning-fill` is untested.** The token was added at `src/styles/tokens.css:42,111` and
   wired into four kit components, but the K6 e2e (`e2e/shell-polish.spec.ts:252`) asserts only
   `--color-warning`. Nothing checks the graphic tone's contrast or that components use it.

5. **Prettier fails on six files this lane touched.** `npx prettier --check` reports
   `src/core/order.ts`, `src/core/order.test.ts`, `src/views/NotFoundPage.vue`,
   `src/views/NotFoundPage.test.ts`, `src/ui/kit/KitBadge.test.ts`, `e2e/shell-polish.spec.ts`. CI
   does not run prettier, so this does not fail the gate, but it breaks the repo's
   `proseWrap: always` convention. (`src/ui/TestLayout.vue` also fails, but it fails identically on
   the base commit — pre-existing, not this lane.)

6. **A tautological test.** `src/views/NotFoundPage.test.ts:30` ("uses the shared page container
   width") asserts only that `.notfound` has class `notfound` and that `.notfound__card` exists. It
   cannot fail and does not measure width.

7. **A test name that contradicts the new contract.** `src/views/TestPage.test.ts:122` is still
   called "marks a usable module as started when it is visited" but only asserts `enter` was called
   — which is exactly the U3 behaviour the lane changed (opening must _not_ start). The name now
   reads as the opposite of the assertion.

8. **U8 is environment-fragile.** `e2e/shell-polish.spec.ts:143` requires some route to be taller
   than 900px (`expect(tallest.doc).toBeGreaterThan(900)`). The comment admits no single route is
   guaranteed to overflow; if a later lane shortens all four, the test fails for a reason unrelated
   to the rail.

Non-findings, checked and clean: U1/U1b (unit + e2e), U2 (unit + e2e), U3 (three unit tests + e2e),
U4 (`order.test.ts` + e2e, and all four consumers read `useModuleStates().modules`), U6 (two unit
tests), U7 (e2e), N1/404 (unit + e2e), K1–K5 (e2e), TABS, KIT, CHIP (unit + e2e), V5 (unit), V3
(four unit tests), V4 (a11y spec). `capability.state.unavailable` is outside the `CapabilityState`
union but is pre-existing on the base commit, not this lane.

## Constraint compliance

No lane file edited. No server bound. Only new files under `audits/w4-shell-polish/`. `npm ci` run
because the existing `node_modules` was incomplete. Nothing pushed to `rebuild/v2`, nothing merged
to `main`.
