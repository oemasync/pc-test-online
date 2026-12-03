# W5 — Quality gate audit of `main` (`00d97ed`)

Read-only audit of the `main` quality gate. No product, test or config file was modified; the only
file this branch adds is this report.

- Worktree: `/reiki/projects/pc-test-online.worktrees/audit-w5-gate`, branch `audit/w5-gate`
  (from `origin/main` @ `00d97ed`).
- Host: ct124, 16 cores, 48 GB RAM, **load average 78 → 184 during the run** (shared host).
- Node v22.23.2, npm 10.9.8, `@playwright/test` 1.65.1, prettier 3.10.1.
- Raw logs: `/reiki/projects/pc-test-online-logs/audit-w5-gate/` (`01-…` … `14-…`).
- E2E port used: `E2E_PORT=4202` as instructed.

## Verdict

**The gate does not pass on `main` as checked out.** Three independent problems, in order of
severity:

1. **`npx prettier --check .` fails on 259 of 341 tracked files (exit 2), including a hard parse
   error.** The checked-in `.prettierrc.json` (4-space, semicolons, `printWidth` 100) does not match
   the style the source is actually written in (2-space, no semicolons). `npm run format` would
   rewrite essentially the whole repo. Prettier is **not** in CI, so CI is green while this fails.
2. **`npm run test` and `npm run coverage` fail on `main` (10 and 5 failures).** All are
   `TestTimeoutError` at the 5000 ms default, not assertion failures; all 8 affected files pass
   104/104 in isolation. This is host-load flake, but the gate is still red on a loaded host, and
   the CI-only 20 s timeout (`vite.config.ts:79`) is what makes CI green.
3. **One E2E spec fails deterministically: `e2e/webcam.spec.ts:3` — 3/3 runs, and 3/3 with CI
   timeouts.** The fake camera delivers 6–10 fps, `evaluateWebcamVerdict` requires ≥ 15 fps
   (`src/tests/webcam/logic.ts:304`), so the suggestion is permanently "Frame rate is low" and the
   spec's `/camera works/i` assertion can never hold on this host.

Everything else is green: `npm ci`, `npm run lint`, `npm run typecheck`, `npm run build`,
`npm run size-check`, `npm run csp-check`, and 121/123 E2E tests.

## Commands and exit codes

| # | Command | Exit | Result |
|---|---------|------|--------|
| 01 | `npm ci` | **0** | 222 packages, 6 vulnerabilities (5 moderate, 1 critical) |
| 02 | `npm run lint` | **0** | clean, `--max-warnings 0` |
| 03 | `npm run typecheck` | **0** | clean (`vue-tsc --noEmit`) |
| 04 | `npm run test` | **1** | 10 failed / 1101 passed (92 files, 4 failed) |
| 05 | `npm run coverage` | **1** | 5 failed / 1106 passed; **no coverage/ report written** |
| 06 | `npm run build` | **0** | built in 7.07 s, 120 precache files, build `2cbd352b` |
| 07 | `npx prettier --check .` | **2** | 259 files differ + 1 parse error |
| 08 | `npm run size-check` | **0** | entry 9599 B gzip (budget 18720) — OK |
| 09 | `npm run csp-check` | **0** | 0 CSP / 0 unrecognized / 0 CORS / 0 page errors |
| 10 | `E2E_PORT=4202 npm run e2e` | **1** | 121 passed, 2 failed (4.2 m) |
| 11 | rerun of the 8 failed vitest files | **0** | 104/104 pass in isolation |
| 12 | rerun `shell-polish` + `webcam`, `--retries=2` | **1** | webServer 180 s timeout (load), no tests ran |
| 13 | rerun `shell-polish` + `webcam`, `--retries=2 --timeout=180000` | **1** | 22 passed, 1 failed (webcam, 3/3) |
| 14 | `CI=1 E2E_PORT=4202 npx playwright test e2e/webcam.spec.ts --retries=2` | **1** | 1 passed, 1 failed (webcam, 3/3) |

## Failures

### F1 — `npm run test`, 10 failures (exit 1)

All ten are timeouts, none an assertion:

```
TestTimeoutError: Test timed out in 5000ms.
```

| Spec | file:line |
|------|-----------|
| OverviewPage › H1: a card that never ran shows readiness… | `src/views/OverviewPage.test.ts:73` |
| OverviewPage › H1: a running test shows the running pill… | `src/views/OverviewPage.test.ts:56` (HookTimeoutError, 10 s `beforeEach`) |
| BatteryTest › calls getBattery bound to navigator | `src/tests/battery/__tests__/BatteryTest.test.ts:54` |
| BatteryTest › renders the charge level in the big readout | `src/tests/battery/__tests__/BatteryTest.test.ts:63` |
| GamepadTest › renders the controls card and the Connection section… | `src/tests/gamepad/__tests__/GamepadTest.test.ts:83` |
| SensorsTest › shows the no-sensors empty state… | `src/tests/sensors/__tests__/SensorsTest.test.ts:28` |
| SensorsTest › offers a Skip action inside the no-sensors empty state | `src/tests/sensors/__tests__/SensorsTest.test.ts:37` |
| SensorsTest › offers no suggestion when no motion sensors exist at all | `src/tests/sensors/__tests__/SensorsTest.test.ts:76` |
| SensorsTest › shows Not requested (neutral) before any permission prompt | `src/tests/sensors/__tests__/SensorsTest.test.ts:88` |
| SensorsTest › removes listeners, clears timers and stops sensors on unmount | `src/tests/sensors/__tests__/SensorsTest.test.ts:290` |

**Probable cause: host load, not a defect.** Load average was 78–117 for the whole window. The
default `testTimeout` is 5000 ms locally and only raised to 20 s under `CI`
(`vite.config.ts:79`). Rerunning exactly those 8 files in isolation gave **8 files / 104 tests, all
passing, 25.8 s** (log `11`). The sensors module is the worst offender because every mount starts a
`requestAnimationFrame` loop plus a 200 ms tick (`src/tests/sensors/SensorsTest.vue:697-711`), so a
starved worker blows the 5 s budget before the first assertion.

### F2 — `npm run coverage`, 5 failures (exit 1)

Same class: `ReportPage.test.ts` (shared report from hash), `TestPage.test.ts` (stale module load),
`BatteryTest.test.ts`, `LevelMeter.test.ts` (~40 % of 40 cells at −36 dBFS), `SystemTest.test.ts`
(GPU renderer from the WebGL string). All timeout-class; all covered by the isolation rerun in F1
except `ReportPage`/`TestPage`/`LevelMeter`/`SystemTest`, which were in the same 8-file rerun and
passed.

**Coverage gaps: not measurable from this run.** Because vitest exits non-zero on test failure it
never emits the v8 report — `coverage/` does not exist after `npm run coverage`, and the
per-directory table was never printed. The thresholds that *would* be enforced are
`src/core/**` and `src/lib/**` at 90 % lines/branches/functions/statements
(`vite.config.ts:87-90`); no threshold failure was reported, but that is vacuous here. **Getting a
real coverage number requires a green test run**, i.e. a host with load ≲ 20 or `CI=1`.

### F3 — `npx prettier --check .` (exit 2)

259 of 341 tracked files are reported as differently formatted, plus one hard error:

```
[error] src/ui/TestLayout.vue: SyntaxError: Unexpected closing tag "span".
 It may happen when the tag has already been closed by another tag. (180:15)
```

The parse error is a real malformed-template signal at `src/ui/TestLayout.vue:180` (the
`</span>` closing `tl__suggestion-text` at lines 178-180 inside a `<template v-if>`), yet
`npm run build` (vue-tsc + vite) succeeds, so the SFC compiler tolerates what prettier's HTML
parser rejects.

Root cause of the 259: `.prettierrc.json` specifies 4-space indent, semicolons, `printWidth` 100;
the source is written 2-space, no semicolons. Verified independently by copying
`src/core/paths.ts` + `.prettierrc.json` to a scratch dir and running prettier there — same
result, so it is the config, not the worktree. Example diff:

```
<   const id = path.split('/')[2]
>     const id = path.split('/')[2];
```

Prettier is **not run in CI** (`.github/workflows/ci.yml` has no prettier step), so this never
blocks a merge.

### F4 — E2E: 2 failures out of 123 (exit 1)

**F4a — `e2e/webcam.spec.ts:3` "webcam live preview reports real frames and metrics" — real,
load-dependent, deterministic on this host.**

```
Error: expect(locator).toContainText(expected) failed
Locator: locator('.tl__suggestion-text').first()
Expected pattern: /camera works/i
Received string:  "Frame rate is low: 7 fps measured"
   at e2e/webcam.spec.ts:80:62
```

Failed in the full run, then 3/3 more times (retries #1 and #2 in log `13`, and again under `CI=1`
in log `14`, where the timeout is 90 s and the expect timeout 15 s). Measured rates across runs:
1, 6, 7, 8, 9, 10 fps — never ≥ 15.

**Probable cause: the assertion assumes a frame rate this host cannot deliver.** The fake device
(`--use-fake-device-for-media-stream`) yields ~7 fps under load; `evaluateWebcamVerdict` returns
`lowFps` whenever `measuredFps < 15` (`src/tests/webcam/logic.ts:304`) and only returns
`suggest.works` at ≥ 15 (`logic.ts:313`). The spec demands the pass verdict
(`e2e/webcam.spec.ts:80`) with a 20 s budget. This is a genuine gate defect: the spec is
unpassable on a loaded host, and CI's longer timeouts do not help because the fps ceiling is
environmental, not temporal.

**F4b — `e2e/shell-polish.spec.ts:147` "rail full height (U8)" — flake.**

```
Error: no route was taller than the viewport
Expected: > 900
Received:   900
   at e2e/shell-polish.spec.ts:168:70
```

The spec walks four routes and keeps the tallest document
(`e2e/shell-polish.spec.ts:152-168`); on this run every route laid out at exactly the 900 px
viewport, so the `toBeGreaterThan(900)` precondition failed. It **passed on rerun** (log `13`,
11.1 s). Probable cause: a genuine product change, not timing — the spec's own comment at
`e2e/shell-polish.spec.ts:149-150` says "the module polish landed on main, so no single route is
guaranteed to overflow any more", and on this run none of the four probed routes
(`/test/sensors`, `/test/display`, `/test/keyboard`, `/test/benchmark`) exceeded 900 px. The
`toBeGreaterThan(900)` precondition is therefore only intermittently satisfiable; whether any
given run passes depends on which route happens to overflow. Genuine flake, load-amplified.

## Flakes (rerun up to 2×)

| Spec | Runs | Verdict |
|------|------|---------|
| `e2e/shell-polish.spec.ts:147` rail full height (U8) | 2 | **flake** — fail then pass |
| `e2e/webcam.spec.ts:3` webcam live preview | 4 (2 + 2 retries, +1 under `CI=1`) | **not a flake** — deterministic fail |
| 10 vitest timeouts (F1/F2) | 1 rerun of all 8 files | **load flake** — 104/104 pass in isolation |

## Coverage gaps

Not obtainable (see F2). The intended floors are 90 % across the board for `src/core/**` and
`src/lib/**`; nothing under 80 % can be reported because no report was produced. Any statement
about per-directory coverage from this run would be invented.

## Prettier failures

259 files (list in log `07`), plus the `src/ui/TestLayout.vue:180` parse error. Not a CI gate.

## CI vs local mismatches

CI (`.github/workflows/ci.yml`) runs, in order: `npm ci` → `npm run lint` → `npm run typecheck` →
`npm run coverage` → `npm run build` → `npm run size-check` (quality job, Node 22 **and** 24), and
`npm ci` → `npx playwright install --with-deps chromium` → `npm run build` → `npm run csp-check` →
`npm run e2e` (e2e job, Node from `.nvmrc` = 24).

Reproduced locally: all of them.

**CI steps not reproducible locally / not equivalent:**

1. **`npx playwright install --with-deps chromium`** — needs root apt and downloads browsers; the
   worktree already had `chromium-1255` cached, so the install was a no-op. Not reproducible as a
   meaningful step offline.
2. **Node 24 matrix leg** — local Node is 22.23.2; the `node: [22, 24]` leg is untested locally.
3. **GitHub-hosted runners** (`ubuntu-latest`, `actions/*`, `github/codeql-action`,
   `actions/dependency-review-action`) — CodeQL and dependency-review are not runnable locally at
   all.
4. **`npm run csp-check` does exist** — contrary to the task brief, `csp-check` is in
   `package.json:21`, and `CLAUDE.md` (5 lines) never mentions it; the brief's premise is wrong on
   both counts. It is wired into CI at `ci.yml:93`.
5. **Timeouts differ, which changes the verdict.** Local `testTimeout` 5 s vs CI 20 s
   (`vite.config.ts:79`); Playwright timeout 30 s vs 90 s, expect 5 s vs 15 s, retries 0 vs 2,
   workers 4 vs 2, webServer 180 s vs 600 s (`playwright.config.ts:7-13,34`). **CI is materially
   more permissive than a local run**, which is why CI can be green while `npm run test` is red
   here.
6. **Prettier is in neither CI nor `npm run check`** (`package.json:22` = lint + typecheck + test +
   build), so the 259-file formatting failure is invisible to the gate.

## Numbered findings

1. **`prettier` is not part of the gate at all** — absent from `.github/workflows/ci.yml` and from
   the `check` script (`package.json:22`). A 259-file formatting divergence and a template parse
   error therefore never fail CI. (`package.json:22`, `.github/workflows/ci.yml:38-51`)
2. **`.prettierrc.json` contradicts the codebase's actual style** — 4-space + semicolons vs 2-space
   + none; `npm run format` would rewrite the repo. (`.prettierrc.json:1-26`, e.g.
   `src/core/paths.ts:4-8`)
3. **`src/ui/TestLayout.vue:180` is not parseable by prettier's HTML parser** ("Unexpected closing
   tag `span`") even though `vue-tsc` + vite build fine — a latent template-structure smell.
   (`src/ui/TestLayout.vue:176-181`)
4. **The local test timeout is 5 s and the suite needs more on a loaded host** — 10 timeouts at
   `main`, 0 in isolation. CI's 20 s hides it. (`vite.config.ts:79`)
5. **`npm run coverage` produces no report when any test fails**, so the 90 % floors on
   `src/core/**` and `src/lib/**` are unverified in exactly the runs where you would want them.
   (`vite.config.ts:83-91`)
6. **`e2e/webcam.spec.ts:80` is unpassable on this host** — the fake camera caps at ~7–10 fps and
   the verdict needs ≥ 15. Deterministic, survives retries and CI timeouts.
   (`e2e/webcam.spec.ts:80`, `src/tests/webcam/logic.ts:304,313`)
7. **`e2e/shell-polish.spec.ts:168` asserts a precondition the product no longer guarantees** —
   the spec's own comment says module polish landed, so no route must overflow; the `> 900`
   precondition fails whenever none of the four probed routes overflows, and passed on rerun.
   (`e2e/shell-polish.spec.ts:149-168`)
8. **CI and local disagree on every timing knob** (timeouts, retries, workers, webServer), so "green
   in CI" and "green locally" are different claims. (`playwright.config.ts:7-13,34`,
   `vite.config.ts:79`)
9. **A stray tracked file named `=`** sits at the repo root (empty, committed in `297688f`).
   (repo root `=`)
10. **`npm audit` reports 6 vulnerabilities (1 critical, 5 moderate)** on a clean `npm ci`;
    `dependency-review.yml` only runs on PRs, so `main` itself is never gated on this.
    (`log 01`, `.github/workflows/dependency-review.yml:3`)
11. **The task brief's premise about `csp-check` is wrong**: the script exists
    (`package.json:21`) and runs clean (exit 0); `CLAUDE.md` does not mention CSP at all.
    (`package.json:21`, `CLAUDE.md:1-5`, `log 09`)
12. **The CSP check is a local/CI script, not an nginx-executed check** — `scripts/csp-check.mjs`
    re-implements a static server and parses `nginx/security-headers.conf` with a regex; nginx
    itself is not installed here, so the real nginx config path is never exercised.
    (`scripts/csp-check.mjs:18-24`, `nginx/security-headers.conf`)

## Reproduce

```bash
npm ci
npm run lint && npm run typecheck
npm run test          # red on a loaded host (timeouts)
npm run coverage      # red, and writes no coverage/ dir
npm run build && npm run size-check
npx prettier --check .          # exit 2
npm run csp-check
E2E_PORT=4202 npm run e2e       # 1 deterministic webcam failure
```