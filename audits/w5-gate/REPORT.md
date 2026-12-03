# W5 — Quality gate audit of `main` (`00d97ed`)

Read-only audit of the `main` quality gate. No product, test or config file was modified; the only
file this branch adds is this report.

- Worktree: `/reiki/projects/pc-test-online.worktrees/audit-w5-gate`, branch `audit/w5-gate`
  (from `origin/main` @ `00d97ed`).
- Host: ct124, 16 cores, 48 GB RAM, **load average 78 → 184 during the run** (shared host).
- Node v22.23.2, npm 10.9.8, `@playwright/test` 1.65.1, prettier 3.10.1.
- Raw logs: `/reiki/projects/pc-test-online-logs/audit-w5-gate/` (`01-…` … `17-…`).
- E2E port used: `E2E_PORT=4202` as instructed.

## Verdict

**CI would be green; the local gate is red.** That gap is the audit's real finding. Measured both
ways on the same commit:

- **As CI runs it (`CI=1`): `npm run test` 1111/1111 pass (exit 0), `npm run coverage` passes with
  a report (exit 0), `npm run e2e` 122 passed / 1 flaky (exit 0).**
- **As a developer runs it locally (no `CI`): `npm run test` 10 failures, `npm run coverage` 5
  failures (no report written), `npm run e2e` 2 failures — all exit 1.**

Three independent problems, in order of severity:

1. **The local gate is red purely because of timeouts that CI's config hides.** All 10 vitest
   failures are `TestTimeoutError` at the 5000 ms default; all 8 affected files pass 104/104 in
   isolation, and all 1111 pass under `CI=1` (20 s). `vite.config.ts:79` makes the suite
   load-sensitive: green in CI, red on any loaded host.
2. **`npx prettier --check .` fails on 259 of 341 tracked files (exit 2), including a hard parse
   error** — and prettier is in neither CI nor `npm run check`, so nothing catches it. The
   checked-in `.prettierrc.json` (4-space, semicolons) does not match the source's actual style
   (2-space, no semicolons); `npm run format` would rewrite the repo.
3. **`e2e/webcam.spec.ts:3` is a load-dependent flake, not a deterministic failure.** It failed 3/3
   at the local 30 s timeout (fake camera 6–10 fps vs the ≥ 15 fps the verdict needs,
   `src/tests/webcam/logic.ts:304`), but **passes under `CI=1`** (90 s, 8.8 s) — so CI is green
   while a local run cannot pass it. `e2e/shell-polish.spec.ts:147` is a second, genuine flake
   (fail → pass, and flaky under `CI=1`).

Everything else is green in both modes: `npm ci`, `npm run lint`, `npm run typecheck`,
`npm run build`, `npm run size-check`, `npm run csp-check`.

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
| 15 | `CI=1 npm run test` | **0** | **1111/1111 pass** (92 files), 29.9 s |
| 16 | `CI=1 npm run coverage` | **0** | report written; 78.7 % stmts / 70.85 % branch / 79.51 % funcs / 80.81 % lines |
| 17 | `CI=1 E2E_PORT=4202 npm run e2e` | **0** | **122 passed, 1 flaky** (shell-polish U8), 4.4 m |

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

**Coverage gaps: measurable only under `CI=1`.** A local `npm run coverage` writes no report at all
because vitest bails on the test failures (`coverage/` does not exist afterwards). With `CI=1` the
suite is green and the v8 report is emitted:

```
All files          |    78.7 |    70.85 |   79.51 |   80.81 |
 src               |   60.86 |    35.78 |   45.83 |   64.02 |
 src/core          |   94.85 |     90.1 |     100 |   99.57 |
 src/lib           |   95.89 |    93.02 |     100 |   95.58 |
 src/ui            |   85.06 |    79.16 |   90.69 |   86.36 |
 src/ui/kit        |   94.98 |    82.96 |     100 |   98.66 |
 src/ui/shell      |   95.59 |    95.58 |    87.5 |   94.96 |
 src/views         |   67.65 |     55.7 |   67.78 |   70.57 |
```

**The only enforced floors are `src/core/**` and `src/lib/**` at 90 %**
(`vite.config.ts:87-90`), and both pass — `src/core` 94.85/90.1/100/99.57 and `src/lib`
95.89/93.02/100/95.58. No threshold is breached, so `npm run coverage` exits 0 under `CI=1`.

**Everything else is ungated, and much of it is far under 80 %.** Directory rollups below 80 % on
any metric: `src` (60.86/35.78/45.83/64.02), `src/tests/benchmark` (75.75/73.74/83.92/77.25),
`src/tests/display` (72.99/69.54/74.68/74.25), `src/tests/gamepad` (75.95/65.79/83.01/78.81),
`src/tests/microphone` (76.92/61.4/73.63/79.3), `src/tests/mouse` (79.24/73.23/80/80.27),
`src/tests/sensors` (82.76/65.12/77.37/84.83), `src/tests/speakers` (57.08/46.1/53.72/60.44),
`src/tests/touch` (75.7/65.16/84.7/78.23), `src/views` (67.65/55.7/67.78/70.57).

Worst individual files (lines): `src/main.ts` 0 %, `src/ui/DeviceSelect.vue` 0 %,
`src/ui/PermissionPrompt.vue` 0 %, `src/tests/mouse/MouseWheel.vue` 0 %,
`src/tests/display/SharpnessPanel.vue` 7.04 %, `src/tests/benchmark/worker.ts` 17.46 %,
`src/tests/gamepad/PadPicker.vue` 21.73 %, `src/tests/display/CapabilityPanel.vue` 23.52 %,
`src/tests/microphone/Recorder.vue` 28.28 %, `src/tests/gamepad/TriggerPanel.vue` 35.71 %,
`src/views/ReportPage.vue` 64.4 %, `src/views/OverviewPage.vue` 75 %.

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

### F4 — E2E: 2 failures out of 123 locally (exit 1); both pass or flake-pass under `CI=1`

**F4a — `e2e/webcam.spec.ts:3` "webcam live preview reports real frames and metrics" — load-dependent
flake; fails locally, passes under `CI=1`.**

```
Error: expect(locator).toContainText(expected) failed
Locator: locator('.tl__suggestion-text').first()
Expected pattern: /camera works/i
Received string:  "Frame rate is low: 7 fps measured"
   at e2e/webcam.spec.ts:80:62
```

Failed in the full local run, then 3/3 more times (retries #1/#2 in log `13`, and again under
`CI=1` with only the 15 s expect timeout in log `14`, where the spec has 90 s but the assertion
itself is capped at 20 s by `e2e/webcam.spec.ts:81`). Measured rates: 1, 6, 7, 8, 9, 10 fps —
never ≥ 15.

**But the full suite under `CI=1` passes it in 8.8 s** (log `17`, line 128). The difference is
load: at load ~40 the fake camera sustains ≥ 15 fps; at load 100–180 it delivers ~7.

**Probable cause: the fake camera's frame rate is load-dependent and the spec asserts a verdict that
needs ≥ 15 fps.** `evaluateWebcamVerdict` returns `lowFps` whenever `measuredFps < 15`
(`src/tests/webcam/logic.ts:304`) and only `suggest.works` at ≥ 15 (`logic.ts:313`); the spec
demands the pass verdict at `e2e/webcam.spec.ts:80`. Genuine flake, not a product defect — but a
spec that only passes on an idle host is a gate reliability problem.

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
| `e2e/shell-polish.spec.ts:147` rail full height (U8) | 3 | **flake** — fail, then pass, then flaky under `CI=1` |
| `e2e/webcam.spec.ts:3` webcam live preview | 5 local + 1 under `CI=1` | **load flake** — fails at 30 s/loaded, passes at 90 s/`CI=1` |
| 10 vitest timeouts (F1/F2) | 1 rerun of all 8 files + `CI=1` full run | **load flake** — 104/104 isolated, 1111/1111 under `CI=1` |

## Coverage gaps

Measurable only under `CI=1` (a local run writes no report — see F2). The enforced floors are
`src/core/**` and `src/lib/**` at 90 %, and both pass (`src/core` 94.85/90.1/100/99.57,
`src/lib` 95.89/93.02/100/95.58). Everything else is ungated; the full per-directory table and the
sub-80 % list are in F2 above. Headline: `All files` 78.7 % stmts / 70.85 % branch / 79.51 % funcs /
80.81 % lines, with `src/views` at 67.65 % and `src/tests/speakers` at 57.08 %.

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
5. **Timeouts differ, and that flips the verdict.** Local `testTimeout` 5 s vs CI 20 s
   (`vite.config.ts:79`); Playwright timeout 30 s vs 90 s, expect 5 s vs 15 s, retries 0 vs 2,
   workers 4 vs 2, webServer 180 s vs 600 s (`playwright.config.ts:7-13,34`). **Measured: the same
   commit is red locally (test 10 failures, coverage 5, e2e 2) and green under `CI=1`
   (1111/1111, coverage exit 0, e2e 122 passed / 1 flaky).** "Green in CI" and "green locally" are
   different claims on this repo.
6. **Prettier is in neither CI nor `npm run check`** (`package.json:22` = lint + typecheck + test +
   build), so the 259-file formatting failure is invisible to the gate.
7. **Coverage thresholds cover only `src/core/**` and `src/lib/**`.** The rest of `src` — including
   `src/views` at 67.65 % stmts and `src/tests/speakers` at 57.08 % — has no floor at all, so a
   large coverage regression outside those two trees would merge silently
   (`vite.config.ts:87-90`).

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
   `main`, 0 in isolation, 0 under `CI=1`. CI's 20 s hides it. (`vite.config.ts:79`)
5. **`npm run coverage` produces no report when any test fails**, so the 90 % floors on
   `src/core/**` and `src/lib/**` are unverified in exactly the runs where you would want them.
   (`vite.config.ts:83-91`)
6. **`e2e/webcam.spec.ts:80` only passes on an idle host** — the fake camera needs ≥ 15 fps
   (`src/tests/webcam/logic.ts:304,313`) and delivers ~7 fps at load 100+; passes under `CI=1`
   (8.8 s) but fails 4/4 locally. (`e2e/webcam.spec.ts:80-82`)
7. **`e2e/shell-polish.spec.ts:168` asserts a precondition the product no longer guarantees** —
   the spec's own comment says module polish landed, so no route must overflow; the `> 900`
   precondition fails whenever none of the four probed routes overflows, and passed on rerun.
   (`e2e/shell-polish.spec.ts:149-168`)
8. **CI and local disagree on every timing knob** (timeouts, retries, workers, webServer), so "green
   in CI" and "green locally" are different claims — measured red locally, green under `CI=1`.
   (`playwright.config.ts:7-13,34`, `vite.config.ts:79`)
9. **Coverage floors exist only for `src/core/**` and `src/lib/**`**; `src/views` (67.65 % stmts,
   55.7 % branch) and `src/tests/speakers` (57.08 % stmts, 46.1 % branch) are ungated.
   (`vite.config.ts:87-90`, log `16`)
10. **A stray tracked file named `=`** sits at the repo root (empty, committed in `297688f`).
    (repo root `=`)
11. **`npm audit` reports 6 vulnerabilities (1 critical, 5 moderate)** on a clean `npm ci`;
    `dependency-review.yml` only runs on PRs, so `main` itself is never gated on this.
    (`log 01`, `.github/workflows/dependency-review.yml:3`)
12. **The task brief's premise about `csp-check` is wrong**: the script exists
    (`package.json:21`) and runs clean (exit 0); `CLAUDE.md` does not mention CSP at all.
    (`package.json:21`, `CLAUDE.md:1-5`, `log 09`)
13. **The CSP check is a local/CI script, not an nginx-executed check** — `scripts/csp-check.mjs`
    re-implements a static server and parses `nginx/security-headers.conf` with a regex; nginx
    itself is not installed here, so the real nginx config path is never exercised.
    (`scripts/csp-check.mjs:18-24`, `nginx/security-headers.conf`)

## Reproduce

```bash
npm ci
npm run lint && npm run typecheck
npm run test          # red on a loaded host (10 timeouts); green with CI=1
npm run coverage      # red locally, and writes no coverage/ dir; green with CI=1
npm run build && npm run size-check
npx prettier --check .          # exit 2 (259 files + 1 parse error)
npm run csp-check
E2E_PORT=4202 npm run e2e       # 2 failures locally; CI=1 -> 122 passed, 1 flaky
```