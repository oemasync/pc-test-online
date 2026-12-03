# W5 — Independent review of the test modules (`src/tests/`, `e2e/`)

**Verdict: the modules are structurally sound but not yet trustworthy as measurement tools.**
The framework-free `logic.ts` layers are well covered by unit tests, i18n en/es parity is
complete across all 12 modules, and unmount cleanup is present almost everywhere. But four
measurement paths report numbers that are wrong by a fixed factor or in the wrong unit, one
whole verdict branch is unreachable, and the pass-suggestion gate on two modules can never
open. None of these are style issues: each one makes a healthy device look broken or a broken
device look healthy.

Scope: every module under `src/tests/` (keyboard, mouse, gamepad, touch, display, webcam,
microphone, speakers, sensors, battery, system, benchmark) plus the 23 Playwright specs in
`e2e/`. Read-only: no product, test or config file was modified.

## Test-suite baseline (recorded, not a finding)

`npx vitest run --reporter=verbose` on a host with load ~90 / 16 cores:

```
Test Files  8 failed | 84 passed (92)
     Tests  36 failed | 1075 passed (1111)
  Duration  229.79s
EXIT=1
```

Every one of the 36 failures is a ~5000 ms default-timeout shape, and a focused re-run of all
eight affected files (`battery`, `system`, `sensors`, `mouse`, `views/ReportPage`,
`views/OverviewPage`, `ui/shell/TestRail`, `__tests__/locale-completeness`) came back
**216/216 green**. These are load flakes on this host, not regressions on `main`. Log:
`audits/w5-review-modules/vitest.log`, `audits/w5-review-modules/vitest-focused.log`.

## Findings

### 1. `bug` — multi-thread throughput is understated 3×, so scaling efficiency reads ~0.33 on a perfectly scaling CPU
`src/tests/benchmark/worker.ts:336` (vs `:310`)

The single-thread phase scores `singleRepeats * 3` work units (`:310`) because one
`timeCpu(repeats)` iteration runs `runCpuOnce()`, which is three workloads (intHash, primeSieve,
matrix — `:91-97`). The multi-thread phase scores `singleRepeats * hw` (`:336`) — the `* 3` is
missing, even though every child runs the same `timeCpu(repeats)` (`:425`).

Verified numerically (`node -e`, repeats=100, hw=8, both phases 1000 ms):

```
single=300  reported=800  actual=2400
se_reported=0.333  se_actual=1.0
```

Failure scenario: an 8-core CPU that scales linearly is reported as 33 % efficient and the
"CPU multi-thread" figure is 3× too low; the score and the tier both drop.
Fix: `multiThreadThroughput(singleRepeats * 3 * hw, multi.durationMs)`.

### 2. `bug` — touch precision is a surface fraction displayed as pixels
`src/tests/touch/TouchTest.vue:153`, `:199`, `:231-236`; `src/tests/touch/logic.ts:234-252`

`precisionOffset` works on normalised 0..1 points and returns the mean nearest-tap distance in
those units. The metric is keyed `precisionPx`, formatted with one decimal and suffixed
`t('tests.touch.pxUnit')` = `"px"`.

Verified (`node -e`, target 0.5/0.5, tap 0.52/0.5 on a 1000 px surface): true error 20.0 px,
reported `0.0 px`.

Failure scenario: every touch device looks perfect; a user with a 20 px misalignment sees 0.0 px.
Fix: multiply by the measured surface width/height (or report a percentage and relabel the unit).

### 3. `bug` — the touch fail verdict is unreachable, so the module can never fail
`src/tests/touch/logic.ts:295` with `:224`

`summary()` sets `deadZones: total - covered` (`:224`), so `coverage >= 1` implies
`deadZones === 0`. The `coverage >= 1 && deadZones > 0` arm at `:295` can therefore never be
taken, and `evaluateVerdict` only ever returns `pass` or `null`.
Failure scenario: a display with a dead strip is reported as "incomplete", never as a failure.
Fix: decide the verdict from `covered`/`total` alone, or compute `deadZones` independently of
`covered`.

### 4. `bug` — the battery pass suggestion can never fire on a steady battery
`src/tests/battery/BatteryTest.vue:253`, `:373-380`, `:439-440`

`stableSince` is a plain `let`, not a `ref`. `stableEnough` is a `computed` that reads it, so
assigning `stableSince = Date.now()` inside the `setTimeout` (`:378`) triggers no reactivity and
the computed is never invalidated. The `watch` at `:443` therefore never sees `stableEnough`
flip to `true`.
Failure scenario: a laptop sitting at a constant charge never gets a pass suggestion — the
operator has to conclude the module by hand. (It can fire by accident if a `levelchange`
arrives after the 10 s mark, because `rate` is reactive.)
Fix: make `stableSince` a `ref<number | null>(null)`.

### 5. `risk` — system writes a result after unmount
`src/tests/system/SystemTest.vue:551`, `:557-562`

`void collect().then(() => { setLive('system', false); suggest('system', …) })` has no `disposed`
guard (contrast `battery`, which checks `disposed` after every `await`), and `onUnmounted` only
drops the WebGL context.
Failure scenario: the user leaves the system tab while `getHighEntropyValues()` /
`requestAdapter()` / `storage.estimate()` is still pending; the module then publishes a live
reading and a pass suggestion for a page that is no longer mounted.
Fix: add a `disposed` flag and return early from the `then`.

### 6. `risk` — a new `AudioContext` per recording, never closed
`src/tests/microphone/Recorder.vue:199-205`

`attachLiveAnalyser` does `const ctx = new Ctor()` on every recording and keeps only the
`analyser`; nothing ever calls `ctx.close()`, and `liveAnalyser = null` on stop drops the only
reference.
Failure scenario: Chromium caps a page at ~6 live contexts; the 7th `new AudioContext()` throws,
the `catch` swallows it, and the live level meter silently stops working for the rest of the
session.
Fix: store the context and `close()` it in the stop path / `onUnmounted`.

### 7. `risk` — display enables Pass with no sub-test evidence
`src/tests/display/DisplayTest.vue:278-280`

`canPass = totalDefects === 0 && refresh !== null && capability !== null`. `totalDefects` is 0
by default and `capability` is set on mount, so Pass is enabled after only the refresh-rate
measurement.
Failure scenario: the operator concludes "display clean" without ever running the dead-pixel,
uniformity or gradient pass. Fix: require `ranDead && ranUniformity && ranGradients` (the refs
already exist at `:288-290`).

### 8. `risk` — the display pass gate reads "tab opened", not "fullscreen pass run"
`src/tests/display/DisplayTest.vue:306` with `:435-438`

The comment at `:304-305` says each sub-test must be "opened in the fullscreen runner at least
once", but `computeSuggestion` uses `viewedDead/viewedUniformity/viewedGradients`, which the
`tab` watcher sets on tab open. `ranDead/ranUniformity/ranGradients` (set from `@start`) are
only used for the metrics tone.
Failure scenario: clicking through the three tabs is enough to earn a clean-display suggestion.
Fix: gate on `ran*` and keep `viewed*` for the metrics only.

### 9. `risk` — the fullscreen runner binds a global key handler for its whole lifetime
`src/tests/display/FullscreenRunner.vue:235`, `:240`, `:203`

`window.addEventListener('keydown', onKeydown)` is registered on mount, not on `start()`, and the
handler acts on `d`/`D`/arrows/space regardless of whether the overlay is up.
Failure scenario: on the dead-pixel tab, typing `d` in any control (or using arrow keys to move
focus) silently marks a defect and calls `preventDefault()`, breaking normal keyboard use.
Fix: register the listener only while `active` is true, and ignore events whose target is an
input/select/textarea.

### 10. `risk` — mouse chatter is measured across buttons, not per button
`src/tests/mouse/logic.ts:136-146`

`pushClick` keeps a single `timeline.lastAt`, so the interval between a left click and a right
click 20 ms later is recorded as chatter on the right button.
Failure scenario: a user alternating buttons quickly is told their mouse chatters, and the
"chatter" tab shows intervals that belong to a different button.
Fix: key `lastAt` by `button`.

### 11. `risk` — touch pointer rings are cleared mid-gesture
`src/tests/touch/TouchSurface.vue:490-496`

The watcher depends on `props.covered.length`, which grows on every pointer move that paints a
new cell, and its body calls `pointers.clear()`.
Failure scenario: during a slow drag the trail and the pointer rings disappear and reappear on
every new cell, so the surface looks like it is dropping the pointer.
Fix: only clear on `resetToken`/`tab` change; clear `covered`-driven state without touching
`pointers`.

### 12. `cleanup` — webcam publishes a hard-coded variance
`src/tests/webcam/WebcamTest.vue:581`

`luminanceVariance: 0` is written into the shared details payload while the real per-frame
differences are collected at `:637-640`.
Failure scenario: the report claims a perfectly uniform image for every camera.
Fix: compute the variance from `differences` (or drop the field).

### 13. `cleanup` — dead exports and dead components
- `src/tests/webcam/logic.ts:222` `isStaticFrame`, plus `isTooDark` / `isOverexposed`: referenced
  only by their own unit tests; the shell inlines the comparisons.
- `src/tests/speakers/`: `ToneGenerator.vue`, `ChannelTest.vue`, `ChordTest.vue`,
  `PolarityTest.vue`, `SweepTest.vue` are imported only by `src/tests/speakers/__tests__/*`;
  `SpeakersTest.vue` has its own inline implementations of all five.
- `src/tests/gamepad/ControllerVisual.vue:385` `void faceButtonAt;` keeps an unused import alive.
- `src/tests/benchmark/logic.ts:55-69` `summarizeRuns` is annotated "TEST-ONLY" and used nowhere
  else.
Fix: delete, or wire the speakers sub-components into the shell and drop the duplicates.

### 14. `cleanup` — gamepad deadzone does not reach the stick readout
`src/tests/gamepad/GamepadTest.vue:321-324`

`applyDeadzone(axes.value[…], 0)` hard-codes `0`, so the deadzone selector (`:278`, `:297`)
changes drift detection and the drawn circle but never the displayed stick position.
Fix: pass `deadzone.value`, or drop the `applyDeadzone` calls and plot the raw axes.

### 15. `cleanup` — unreachable branch and asymmetric caps in gamepad sampling
`src/tests/gamepad/GamepadTest.vue:635-639` (and the right-hand twin at `:648-651`)

Inside `if (leftSamples.value.length < 1200)` the body re-tests `>= 1200` and shifts — dead code.
The rest-sample buffers are capped at 600 on the left (`:630`) and 1200 on the right (`:642`).
Fix: drop the inner test; pick one cap.

### 16. `risk` — the locale guard covers 3 of 12 modules
`src/tests/__tests__/locale-completeness.test.ts:7-8`

`MODULES = ['sensors','battery','system']` and `RAW_KEY = /tests\.(sensors|battery|system)\./`.
A raw `tests.touch.…` key leaking into the other nine modules is invisible to CI.
(I verified en/es key parity by hand for all 12 modules — currently 0 gaps — so this is a
coverage gap, not a live defect.)
Fix: derive the module list from `src/tests/*/locales` and build the regex from it.

## Per-module notes

- **keyboard** — `logic.ts` state machine and `layout.ts` geometry are clean; `stepEscape`
  idle/armed handling and the OS-reserved set are correct. No cleanup issue found.
- **mouse** — `pushSample`'s 50 ms idle-gap filter and `nearestStandardRate` are right; see
  finding 10 for chatter.
- **gamepad** — `estimatePollingHz` correctly rejects >1000 Hz and non-finite stamps; see
  findings 14 and 15.
- **touch** — `pointToCell` bounds check and `lineCells` interpolation are correct; see
  findings 2, 3 and 11.
- **display** — `estimateRefreshRate` / `removeOutlierIntervals` / `jitterStats` are sound;
  `useFullscreen` cleans up `fullscreenchange` and tolerates the webkit prefix. See findings
  7–9.
- **webcam** — `freezeReducer` + `isFrameStalled` correctly separate "frozen" from "no frames";
  permission and device-missing paths are handled. See findings 12 and 13.
- **microphone** — `analyse` / `clipEventReducer` / `risingZeroCrossing` are correct and the
  graph is torn down on stop; see finding 6. `isAudioSilent` in `logic.ts` is unused (the shell
  has its own `isSilentNow`).
- **speakers** — per-component `onUnmounted` stops oscillators and disconnects nodes, and the
  singleton `AudioContext` in `src/lib/audio.ts` is deliberately shared. See finding 13.
- **sensors** — `windowMs` availability window, median-based `estimateSampleRate` and the
  generic-sensor permission path (`NotAllowedError` → "unknown") are correct.
- **battery** — `toNullableSeconds` (Infinity → null), the ≥3-distinct-levels rule in
  `computeRatePerSecond`, the `-1` details sentinels and the 4-event listener teardown are all
  right; see finding 4.
- **system** — `parseUserAgent` / `isWindows11` (platformVersion ≥ 13) / `parseGpu` ANGLE
  parsing / `formatBytes` base-1000 are correct, and the WebGL context is lost on unmount; see
  finding 5.
- **benchmark** — checksum verification, calibration and the worker teardown (`terminate` on
  done/error/unmount, `benchEpoch` stale-message guard, 250 ms clock interval cleared) are all
  correct; see finding 1 for the scoring factor.
- **e2e** — the specs drive real DOM events and real pages rather than stubbing the modules
  (`touch.spec.ts` dispatches genuine `PointerEvent`s, `mouse.spec.ts` uses real clicks and
  wheel events); `addInitScript` is used only to supply the browser APIs the CI browser lacks
  (battery, gamepad, webcam, microphone). No spec asserts on a mock of the logic under test.