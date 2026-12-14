# GitRoll remediation audit — pc-test-online (scan wHAwW3XenEQ8ux3OxNOM)

Branch: `fix/gitroll-pc-test-online` off `origin/main` (741aed6).
Commits: 397671f, ce5c0bf, 5520d72, a9654ee (author+committer oemasync).
Bugs: 0. Vulnerabilities: 0. Code smells: 106 (CRITICAL 36 / MAJOR 37 / MINOR 33).

## Fixed in code (103)

- Nesting >4 levels (15 CRITICAL): top-level in-page evaluate functions in
  e2e/gamepad.spec.ts (faceButtonsReport, labelBoxesReport), e2e/keyboard-nav
  (motionOffenders), e2e/newmods (installPreciseGeolocation, installFakeNfc);
  shared helpers in e2e/scroll.ts (oneFrame/walkInPage/waitTwoFrames) used by
  e2e/a11y.spec.ts and e2e/theme-boot.spec.ts; sensors empty classes -> named
  fake classes.
- Cognitive complexity (10 CRITICAL): helper splits in src/core/environment.ts,
  history.ts, results.ts, share.ts, reportDetails.ts and the TestPage watch
  callback (onModuleChange/onSameModuleUsable).
- Forbidden void operator (7 CRITICAL + audit extras): caps.refreshInBackground(),
  nextTick(...).catch(...), loadModule(...).catch(...), media.ts
  refreshInBackground(), KitTabs/FullscreenRunner/worker/Recorder/MicrophoneTest
  .catch() forms; VibrationPanel unused `void props` binding dropped.
- var -> const/let (4 CRITICAL): public/theme-boot.js (+ nested ternary split).
- Nested ternaries (12 MAJOR): independent statements/computed helpers in
  App.vue, environment.ts, reportDetails.ts, router.ts, OverviewPage.vue,
  KitButton.vue; vite.config.ts nested template literal flattened.
- Duplicate type imports (6 MINOR): merged in history.ts, results.ts, share.ts.
- Emit call-signature types (7 MINOR): tuple form (DeviceSelect, KitButton,
  KitSelect, KitTabs, KitSegmented, KitSwitch, TestRail).
- Duplicate CSS selectors (3 MAJOR): KitButton, KitTabs, ReportPage merged.
- exec() instead of match (6 MINOR), deprecated navigator.platform alias removed
  with fallback (1 MINOR, environment.ts), ??= (2 MINOR: results.ts, announcer.ts),
  DetailLeaf type alias (2 MINOR), for-of (1 MINOR, share.ts), unnecessary
  assertions removed (5 MINOR, share.ts), optional chain (1 MAJOR, i18n),
  htmlReport escapeHtml (1 MINOR).
- ARIA native elements (MAJOR): div role=group -> <fieldset> (App counters,
  ProfileSwitch, KitMetric); div role=dialog -> native <dialog> (App drawer,
  Overview reset, ReportPage reset); role=status -> <output> (ToastHost,
  TestPage guided); KitMeter -> native <meter>; KitRing -> native <progress>;
  KitSwitch label -> span (form-label association); ReportPage unscored svg
  role=img removed (aria-label kept).

## False positives / needs decision (3) — code correct, do not change

1. src/ui/StatusLight.vue:9 — "Use <img> instead of the img role" (MAJOR).
   False positive: <img> is a void element and cannot contain the status glyph;
   span role="img" + aria-label is the correct ARIA pattern. Inline note added.
2. src/ui/TestLayout.vue:96 — "Elements with ARIA roles must use a valid,
   non-abstract ARIA role. toolbar is not a valid role" (MAJOR).
   False positive: `toolbar` is a valid concrete ARIA role (container for action
   buttons); inline note added.
3. src/ui/kit/KitSegmented.vue:15 + src/ui/kit/KitSwitch.vue:7 —
   "aria-checked is required by radio/switch" (2 MAJOR).
   False positive: `:aria-checked` is bound in source (KitSegmented.vue:16,
   KitSwitch.vue:8); Sonar/GitRoll do not evaluate Vue bindings. Inline notes
   added. Verified by KitSegmented/KitSwitch unit tests (rendered attribute).

Covered by the same class (not in the 106, no change needed): MANY legitimate
role="img"/"radio"/"group"/"status" usages inside src/tests/* panels (canvas/svg
graphics, chip groups) — same rules as 1-3; left unchanged deliberately.

## Verification (all under systemd-run CPUQuota=400% --nice=10)

- npx vue-tsc --noEmit — clean
- npx eslint src e2e vite.config.ts — clean
- npx prettier --check src e2e vite.config.ts — clean
- npm run build — success (html preloads: 2 fonts; precache 134 files)
- npx vitest run — Test Files 121 passed (121); Tests 1570 passed (1570)
- e2e specs tsc-checked standalone (gamepad/keyboard-nav/newmods/a11y/sensors/
  scroll): clean. e2e/theme-boot.spec.ts `a.transitionProperty` error is
  pre-existing in HEAD (e2e excluded from tsconfig) — not introduced here.
- Playwright e2e not run (unit suite + build green; controller instruction was
  code+tests only, no redeploy).
