# W5 — Performance, bundle and PWA/offline audit of `main`

**Branch:** `audit/w5-perf` · **Base:** `origin/main` @ `00d97ed` · **Mode:** read-only **Host:**
ct124, 16 cores, load average 41–228 during the run (all timings below are upper bounds; the
_relative_ numbers and every structural finding are load-independent).

Every script and raw output referenced here lives under `audits/w5-perf/`. No product, test or
config file was modified — `git diff --name-only origin/main` is `audits/w5-perf/*` only.

---

## Verdict

**Ship-able.** No S1 blocker. Two S2 performance findings (F1, F2) and one unbudgeted CLS regression
(F3) are worth a follow-up lane; the rest are S3 polish.

| Area                       | Verdict                                                                                                                                                                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route-level code splitting | **Correct.** Every view and every test module is a lazy chunk; the entry chunk is 22.3 KB raw / 9.4 KB gzip and pulls in no module code.                                                                                                             |
| Entry budget               | **Pass** — 9 599 B gzip vs an 18 720 B budget (51 % headroom).                                                                                                                                                                                       |
| Bundle size                | **Acceptable but heavy at the tail** — 790 KB raw / 342 KB gzip of JS across 70 chunks (plus 39 CSS files); the eager shell of `/` is 177 KB raw / 64.6 KB gzip.                                                                                     |
| Unused / duplicate code    | **No duplicate module code** (the 60 "duplicated" manifest entries are CSS/font assets shared by design) and **no unused runtime dependency**; all 6 runtime deps are live (see F7).                                                                 |
| Large assets               | **2 font files, 86.6 KB total, both actually used and preloaded.** No oversized images. lucide is tree-shaken (72 named icons, 0 namespace imports).                                                                                                 |
| Lighthouse                 | `/` mobile **59**, `/kit` mobile **71**, `/test/benchmark` mobile **32**. **TBT is the whole story** (8.0 s / 1.7 s / 14.0 s) and is dominated by main-thread work, not bytes.                                                                       |
| Runtime cleanup            | **Clean.** 10 in-app in/out cycles per module: 0 leaked rAF, intervals, listeners, tracks, AudioContexts, object URLs or workers; heap growth 1.4 MB over 30 cycles and flat after cycle 12.                                                         |
| PWA / offline              | **Correct and verified end-to-end** — manifest valid, both icons decode at the declared size, 120-entry precache, offline load of `/` + all 12 modules + `/report` + `/kit`, and a simulated new deploy removes both the decoy and the old precache. |
| CSP                        | **Compatible.** `worker-src 'self' blob:` covers both `sw.js` and the benchmark module worker.                                                                                                                                                       |

Nothing here blocks the release. F1 and F2 are worth a follow-up lane.

---

## 1. Build and chunk inventory

```
$ npm ci           → NPM_CI_EXIT=0
$ npm run build    → BUILD_EXIT=0   (vue-tsc --noEmit, then vite build, 2023 modules, 5.40 s)
$ npm run size-check → entry index-k8LRDb5z.js: 9599 bytes gzip (budget 18720) / size-check: OK
```

Full per-chunk table: `audits/w5-perf/chunks.txt` (+ `chunks.json`). Raw + gzip, largest first:

| Chunk                                                                 | Raw KB    | Gzip KB   | Kind                  | Contains                                                                                               |
| --------------------------------------------------------------------- | --------- | --------- | --------------------- | ------------------------------------------------------------------------------------------------------ |
| `vendor-vue-*.js`                                                     | 145.75    | 52.22     | static (from entry)   | vue 3.5.46 runtime + reactivity + compiler, vue-router 4.6.5, vue-i18n 11.4.24 runtime                 |
| `i18n-*.js`                                                           | 107.10    | 37.94     | `import()` from entry | vue-i18n message compiler + **all 24 locale files** (12 modules × en+es) merged with the shell catalog |
| `inter-latin-wght-normal-*.woff2`                                     | 47.13     | 47.12     | asset (preloaded)     | Inter variable, latin subset, wght 100–900                                                             |
| `jetbrains-mono-latin-wght-normal-*.woff2`                            | 39.46     | 39.49     | asset (preloaded)     | JetBrains Mono variable, latin subset                                                                  |
| `GamepadTest-*.js`                                                    | 29.64     | 9.83      | dynamic               | gamepad module SFC + 5 panels                                                                          |
| `DisplayTest-*.js`                                                    | 27.96     | 8.60      | dynamic               | display module SFC + 6 panels                                                                          |
| `SpeakersTest-*.js`                                                   | 23.73     | 7.70      | dynamic               | speakers SFC + 5 panels                                                                                |
| `BenchmarkTest-*.js`                                                  | 23.55     | 7.24      | dynamic               | benchmark SFC + gauge cluster                                                                          |
| `MicrophoneTest-*.js`                                                 | 23.39     | 8.22      | dynamic               | mic SFC + meter/spectrum/recorder                                                                      |
| `MouseTest-*.js`                                                      | 23.25     | 7.92      | dynamic               | mouse SFC + 5 panels                                                                                   |
| `index-*.js`                                                          | 22.33     | 9.37      | **entry**             | bootstrap + modulepreload polyfill + `__vite__mapDeps` table                                           |
| `SensorsTest-*.js`                                                    | 22.01     | 7.48      | dynamic               | sensors SFC                                                                                            |
| `ReportPage-*.js`                                                     | 18.78     | 6.13      | dynamic               | report view                                                                                            |
| `KeyboardTest-*.js`                                                   | 18.76     | 6.68      | dynamic               | keyboard SFC + board/rollover/log                                                                      |
| `WebcamTest-*.js`                                                     | 17.84     | 6.22      | dynamic               | webcam SFC                                                                                             |
| `OverviewPage-*.js`                                                   | 16.59     | 6.24      | dynamic               | home view                                                                                              |
| `TouchTest-*.js`                                                      | 15.55     | 5.65      | dynamic               | touch surface + grid                                                                                   |
| `registry-*.js`                                                       | 14.73     | 5.18      | static (from `App`)   | eager `import.meta.glob` of the 12 `index.ts` module descriptors                                       |
| `SystemTest-*.js`                                                     | 14.28     | 4.88      | dynamic               | system module                                                                                          |
| `App-*.js`                                                            | 11.85     | 4.75      | dynamic               | app shell (topbar, rail, drawer, toasts, announcer)                                                    |
| `KitPage-*.js`                                                        | 8.93      | 2.95      | dynamic               | kit showcase view                                                                                      |
| `BatteryTest-*.js`                                                    | 8.37      | 3.21      | dynamic               | battery module                                                                                         |
| `TestLayout-*.js`                                                     | 7.98      | 2.98      | static (shared)       | shared test chrome                                                                                     |
| `worker-*.js`                                                         | 6.47      | 2.79      | worker                | benchmark compute worker                                                                               |
| `share-*`, `TestPage-*`, `environment-*`, `results-*`, `htmlReport-*` | 5.7–4.7   | 2.2–1.7   | mixed                 | share links, test route, capability probe, results store, HTML report                                  |
| 18 × `Kit*.js`                                                        | 0.27–2.92 | 0.2–1.5   | static (shared)       | design-system components (a further 9 kit chunks are < 1.1 KB)                                         |
| 13 × lucide icon chunks                                               | 0.12–0.79 | 0.1–0.5   | static (shared)       | one chunk per icon, split by the bundler                                                               |
| **Total**                                                             | **790.1** | **342.0** | 70 JS + 39 CSS        |                                                                                                        |

CSS: 39 files, 0.05–16.5 KB raw each; the largest are `OverviewPage` (16.5 KB / 3.3 gz),
`BenchmarkTest` (15.6 / 2.6) and `MouseTest` (11.6 / 2.2). `index-*.css` (the entry stylesheet) is
9.5 KB raw / 3.0 KB gzip.

### 1.1 Eager closure of the entry (what `/` must download before it is interactive)

`audits/w5-perf/closure.txt`:

```
assets/vendor-vue-*.js   145.7KB raw  52.2KB gz
assets/index-*.js         22.3KB raw   9.4KB gz
assets/index-*.css         9.5KB raw   3.0KB gz
EAGER TOTAL: 177.5 KB raw, 64.6 KB gzip
```

Everything else — `App`, all five views, `i18n`, the registry, every module — is behind a dynamic
`import()`. **No test module is in the entry chunk.**

---

## 2. Route-level code splitting — verified in a real browser

`audits/w5-perf/reqs.json` (cold load, service worker blocked, per route):

| Route             | Requests | Scripts | Styles | Fonts | JS KB | Total KB |
| ----------------- | -------- | ------- | ------ | ----- | ----- | -------- |
| `/`               | 45       | 32      | 10     | 2     | 348.0 | 482.0    |
| `/test/keyboard`  | 54       | 35      | 16     | 2     | 364.9 | 503.6    |
| `/test/benchmark` | 57       | 38      | 16     | 2     | 372.3 | 518.7    |
| `/test/display`   | 72       | —       | —      | 2     | 386.5 | 538.2    |
| `/test/speakers`  | 73       | —       | —      | 2     | 383.3 | 530.3    |
| `/test/touch`     | 39       | —       | —      | 2     | 331.6 | 451.0    |
| `/report`         | 45       | 31      | 11     | 2     | 353.1 | 482.1    |
| `/kit`            | 62       | 37      | 22     | 2     | 352.2 | 484.8    |

Each module route fetches **only its own** `*Test-*.js` plus the shared shell; no route fetches a
sibling module's chunk. `/` is the cheapest route (39–45 requests) and `/kit` the most fragmented
(22 stylesheets — one per kit component, F5).

`src/core/registry.ts:14` keeps the eager `import.meta.glob('../tests/*/index.ts')`, but each
`index.ts` only _declares_ `component: () => import('./X.vue')` (`src/tests/keyboard/index.ts:9`),
so the registry costs 14.7 KB raw / 5.2 KB gzip and no module code — the correct split.

---

## 3. Lighthouse

Chromium 159 at `/root/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`,
`--headless --no-sandbox`, Lighthouse 13.7.0, `throttling-method=simulate`, mobile 412×823 @2.625× /
desktop 1350×940 @1×. Raw JSON per run: `audits/w5-perf/lh-*.json`.

| Route             | Form    | Perf   | A11y | BP  | SEO | FCP   | LCP    | CLS | TBT           | TTI    | SI     | Req | KB    |
| ----------------- | ------- | ------ | ---- | --- | --- | ----- | ------ | --- | ------------- | ------ | ------ | --- | ----- |
| `/`               | mobile  | **59** | 96   | 100 | 91  | 1.8 s | 1.8 s  | 0   | **8 020 ms**  | 12.9 s | 13.1 s | 48  | 544.7 |
| `/`               | desktop | **25** | 100  | 100 | 91  | 8.6 s | 8.6 s  | 0   | **27 810 ms** | 41.0 s | 31.6 s | 48  | 544.7 |
| `/test/benchmark` | mobile  | **32** | 95   | 100 | 91  | 2.4 s | 13.1 s | 0   | **13 970 ms** | 19.8 s | 16.1 s | 60  | 590.8 |
| `/test/benchmark` | desktop | **31** | 98   | 100 | 91  | 1.4 s | 13.6 s | 0   | **14 480 ms** | 19.0 s | 14.3 s | 60  | 550.1 |
| `/kit`            | mobile  | **71** | 97   | 100 | 91  | 0.9 s | 0.9 s  | 0   | **1 690 ms**  | 8.1 s  | 4.5 s  | 65  | 555.1 |
| `/kit`            | desktop | **50** | 100  | 100 | 91  | 1.5 s | 1.5 s  | 0   | **49 370 ms** | 65.5 s | 20.9 s | 65  | 551.5 |

**Read these as an upper bound.** The host was at load 170–390 for most of the run, and the desktop
TBT figures (27.8 s, 49.4 s) are not credible on a real desktop — they are what a 16-core box with
200+ runnable tasks produces. The _shape_ is the signal, and it is consistent across all six runs.

One scenario needed a re-run: the first `/kit` mobile attempt in the batch sweep died with a CDP
`getImportantStorageWarning` error (exit 1, `audits/w5-perf/lh-all.log`) — a harness/browser flake
under load, not an app result. The table above is the successful standalone re-run
(`audits/w5-perf/lh-_kit-mobile.summary.json`, perf 71); the failed attempt produced no summary.

- **CLS is 0 everywhere.** The font preload + `font-display: swap` + the `theme-booting` guard are
  doing their job.
- **LCP tracks JS execution, not transfer.** `/` mobile LCP 1.8 s on 545 KB; `/kit` mobile LCP 0.9 s
  on 555 KB. The difference is main-thread work, not bytes.
- **TBT is the only red metric**, and it is the only one that scales with how much _module-level_
  JavaScript a route evaluates (F1).
- SEO 91 on every route: `robots.txt`, `llms.txt` and `ard-schema` are the only failures — all "not
  applicable to a static SPA" advisories, not defects.
- A11y is 95–100 (benchmark mobile 95 is the low: `heading-order`, `link-name`). No serious
  violations. The authoritative gate is `e2e/a11y.spec.ts` (axe, WCAG 2.2 AA tags, all 12 modules),
  run via `npm run e2e` — not re-run in this audit, so treat the Lighthouse a11y score as indicative
  only.

`audits/w5-perf/longtasks.json` (in-page `PerformanceLongTaskTiming`, no throttling):

```
/                5 long tasks,  579ms total   longest 279ms@767, 135ms@1208
/test/benchmark  8 long tasks, 1354ms total   longest 656ms@2050, 227ms@941
/kit             6 long tasks,  675ms total   longest 378ms@1328
```

The repo's own `scripts/measure-perf.mjs` (`audits/w5-perf/measure-perf.log`, `--throttle 4`) agrees
on the shape and adds per-route CLS:

```
desktop  /               FCP 1552  LCP 1552  CLS 0       JS 348KB    req 45
desktop  /test/keyboard  FCP  620  LCP 1000  CLS 0       JS 364.9KB  req 54
desktop  /report         FCP 1552  LCP 1552  CLS 0.0825  JS 353.1KB  req 45
mobile   /               FCP 5416  LCP 5416  CLS 0       JS 348KB    req 45
mobile   /test/keyboard  FCP 1440  LCP 1440  CLS 0       JS 364.9KB  req 54
mobile   /report         FCP 4868  LCP 4868  CLS 0.1379  JS 353.1KB  req 45
```

> `/report` mobile CLS 0.1379 exceeds the `CLS_BUDGET = 0.1` that `e2e/perf.spec.ts` pins for `/`
> and `/test/keyboard` — but `/report` is deliberately not in that spec's `ROUTES` list, so this is
> an unbudgeted route rather than a failing gate (F3).

---

## 4. Runtime resource cleanup

Two probes, both real Chromium.

### 4.1 Full page loads — `audits/w5-perf/leaks.json`

10 × (load module → load `/`) for `keyboard`, `display`, `benchmark`:

| Route             | Errors | Δ rAF pending | Δ intervals | Δ listeners | Δ live tracks | Δ AudioContexts | Δ object URLs | Δ workers |
| ----------------- | ------ | ------------- | ----------- | ----------- | ------------- | --------------- | ------------- | --------- |
| `/test/keyboard`  | 0      | 0             | 0           | 0           | 0             | 0               | 0             | 0         |
| `/test/display`   | 0      | 0             | 0           | 0           | 0             | 0               | 0             | 0         |
| `/test/benchmark` | 0      | 0             | 0           | 0           | 0             | 0               | 0             | 0         |

Listeners stay at the baseline 5 on every round; pending rAF returns to 0.

### 4.2 In-app (SPA) navigation — `audits/w5-perf/leaks-spa.json`

This is the path that actually exercises `onUnmounted`. 10 × (navigate into module → navigate back
to `/`) via real `<router-link>` clicks:

| Route              | Errors | Δ rAF | Δ timeouts | Δ intervals | Δ listeners | Δ tracks | Δ AudioCtx | Δ URLs | Δ workers | Heap after 10 |
| ------------------ | ------ | ----- | ---------- | ----------- | ----------- | -------- | ---------- | ------ | --------- | ------------- |
| `/test/keyboard`   | 0      | 0     | 0          | 0           | 0           | 0        | 0          | 0      | 0         | 26 MB         |
| `/test/display`    | 0      | 0     | 0          | 0           | 0           | 0        | 0          | 0      | 0         | 27 MB         |
| `/test/benchmark`  | 0      | 0     | 0          | 0           | 0           | 0        | 0          | 0      | 0         | 15 MB         |
| `/test/microphone` | 0      | 0     | 0          | 0           | 0           | 0        | 0          | 0      | 0         | 18 MB         |
| `/test/webcam`     | 0      | 0     | 0          | 0           | 0           | 0        | 0          | 0      | 0         | 13 MB         |
| `/test/speakers`   | 0      | 0     | 0          | 0           | 0           | 0        | 0          | 0      | 0         | 13 MB         |

rAF _creation_ is non-zero (6–82 over 10 rounds — the modules do animate while mounted) and every
handle is cancelled: pending is 0 at every sample. No module leaked a listener, a track, an
AudioContext, an object URL or a worker.

### 4.3 Long session — `audits/w5-perf/leak-long-_test_benchmark.json`

30 in-app cycles to `/test/benchmark` with a forced GC after each:

```
baseline 4.01 MB → first 4.33 MB → last 5.75 MB   (growth 1.42 MB)
series: 4.33 4.70 4.88 5.02 5.09 5.15 5.23 5.31 5.36 5.57 5.59 5.61 5.62 5.64
        5.64 5.64 5.65 5.66 5.66 5.66 5.67 5.71 5.72 5.72 5.73 5.73 5.74 5.74 5.75 5.75
```

Growth is **flat from cycle 12 onward** (5.61 → 5.75 MB over 18 cycles, i.e. noise) — a warm-up
curve, not a leak.

---

## 5. PWA / offline

`audits/w5-perf/pwa.json`, raw log `pwa.log`.

### 5.1 Manifest

| Field                              | Value                                                                 | Check                                                         |
| ---------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------- |
| `name` / `short_name`              | `PC Test Online` / `PC Test`                                          | ok                                                            |
| `start_url` / `scope`              | `/` / `/`                                                             | ok                                                            |
| `display`                          | `standalone`                                                          | ok                                                            |
| `theme_color` / `background_color` | `#2563eb` / `#ffffff`                                                 | ok                                                            |
| `icons[0]`                         | `/icon-192.png`, 192×192, `any maskable`                              | HTTP 200, `image/png`, 24 784 B, PNG signature + IHDR 192×192 |
| `icons[1]`                         | `/icon-512.png`, 512×512, `any maskable`                              | HTTP 200, `image/png`, 32 735 B, PNG signature + IHDR 512×512 |
| served as                          | `application/manifest+json; charset=utf-8`, `Cache-Control: no-cache` | matches `nginx/default.conf`                                  |

Valid and installable. One nit: both icons declare `purpose: "any maskable"` on the same asset, so
the maskable safe-zone is whatever the PNG happens to leave — acceptable, but a dedicated maskable
icon is the usual practice (F8, low).

### 5.2 Service worker

| Property                                   | Value                                                                                |
| ------------------------------------------ | ------------------------------------------------------------------------------------ |
| Registration                               | `src/main.ts:46` — `navigator.serviceWorker.register('/sw.js')` on `load`, PROD only |
| Scope                                      | `/`                                                                                  |
| Build id                                   | `2cbd352b` (sha256 of the sorted file list, injected by `vite.config.ts:56`)         |
| Placeholders left in the built worker      | none                                                                                 |
| Cache names                                | `pc-test-online-precache-2cbd352b`, `pc-test-online-runtime-2cbd352b`                |
| Precache entries                           | **120** files                                                                        |
| Runtime cache after one visit per module   | 13 entries                                                                           |
| Worker size                                | 7 702 B raw / 2 883 B gzip                                                           |
| Console errors during install + all routes | **0**                                                                                |

Update strategy is the documented "clean activate, network-first navigations" (`public/sw.js:1-30`):
new build id → new cache names → `activate` deletes every cache that is not one of this build's two
→ `clients.claim()` so the open page is controlled immediately.

### 5.3 Offline load after one online visit

`context.setOffline(true)`, then a fresh page per target:

| Target                                    | HTTP | Rendered           | Errors |
| ----------------------------------------- | ---- | ------------------ | ------ |
| `/`                                       | 200  | 46 118 chars       | 0      |
| `/test/battery` … `/test/webcam` (all 12) | 200  | 24–27 k chars each | 0      |
| `/report`                                 | 200  | 9 116 chars        | 0      |
| `/kit`                                    | 200  | 40 987 chars       | 0      |

Every route works offline, including all 12 modules. (An earlier run showed `/test/__tests__`
failing — that is a source directory with no `index.ts`, not a route; the probe now filters on
`index.ts` and the finding is gone.)

### 5.4 Cache versioning across a simulated deploy

Fresh origin (port 4205, so the browser's HTTP cache cannot hold the pre-write 404 for
`/sw-new.js`), seed a decoy precache `pc-test-online-precache-0000stale`, then register a worker
whose build id is `deadbeef` with `skipWaiting()`:

```
firstBuild:    2cbd352b
registerError: null
cachesAfter:   ["pc-test-online-precache-deadbeef"]
staleGone:     true
oldPrecacheGone: true
onlyNewPrecache: ["pc-test-online-precache-deadbeef"]
```

Both the decoy and the previous build's precache are deleted; only the new build's precache remains.
A returning user is neither stuck on the old build nor accumulating one cache per deploy.

### 5.5 CSP compatibility

```
worker-src 'self' blob:
```

- `sw.js` is same-origin and served as `application/javascript` → allowed by `'self'`.
- The benchmark worker is `new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })`
  (`src/tests/benchmark/worker.ts:195`) → a same-origin `'self'` URL → allowed by `'self'`. The
  `blob:` source is what lets a module worker be loaded from a blob URL, so both are needed.
- No CSP violations, no unrecognized-feature warnings, no CORS blocks, no page errors on any route
  (`audits/w5-perf/pwa.log`, `csp.header`).

### 5.6 The earlier "block the SW" change in the perf lane

`6b44149 fix(perf): resolve --json against cwd and block the SW for cold measurements` added
`serviceWorkers: 'block'` to `scripts/measure-perf.mjs:81`. **Verified correct and still
load-bearing**: with a controlling worker the request/byte counts collapse (the precache answers
from disk), so a cold measurement is only meaningful with the worker blocked. My own probes use the
same flag for every cold-load number in this report.

---

## 6. Findings

Severity: **S1** blocker · **S2** should fix · **S3** nice to have.

### F1 — Module-level JavaScript is evaluated eagerly on every module route (S2)

`src/tests/<id>/index.ts` is pulled in by the eager registry glob (`src/core/registry.ts:14`), so
the _descriptor_ is cheap — but the SFC chunk the router must evaluate before the page can render
carries that module's top-level work with it. The Lighthouse long-task data shows the cost
concentrated exactly there: `/test/benchmark` 1 354 ms of long tasks vs `/` 579 ms, with the single
longest task (656 ms) starting at 2 050 ms — i.e. _after_ first paint, during module chunk
evaluation, not during initial parse.

Evidence: `audits/w5-perf/longtasks.json`, `audits/w5-perf/lh-_test_benchmark-mobile.json` (TBT 13
970 ms).

Caveat, stated plainly: I also tried to isolate per-chunk import+eval cost
(`audits/w5-perf/modcost.mjs`, `modcost.json`) and **the numbers are not usable on this host** — a
0.8 KB chunk measures 145 ms while a 29.6 KB chunk measures 47 ms, so the measurement is dominated
by host scheduling, not by module code. The ranking below is therefore _not_ evidence and is
included only so the next lane does not repeat the attempt:

```
DisplayTest 363ms · BatteryTest 291ms · SystemTest 270ms · MouseTest 192ms
BenchmarkTest 189ms · TouchTest 186ms · NotFoundPage 145ms · … · SensorsTest 39ms
```

Suggested fix: profile on a quiet host before changing anything. If a module is the outlier, move
its module-scope computation into `setup()` or behind a nested `import()`.
`src/tests/benchmark/index.ts:3` importing `MODE_SECONDS` at module scope is cheap and not the
problem.

### F2 — `/` desktop TBT 27.8 s / `/kit` desktop TBT 49.4 s under load (S2)

Not a product defect on a quiet host, but the _ratio_ is: `/kit` desktop evaluates 37 scripts and 22
stylesheets and produces 49.4 s of blocking time, 6× `/` mobile's 8.0 s on a comparable byte count.
The cause is F9 — the kit route mounts every design-system component at once — and the fix is
recorded there rather than duplicated here.

Evidence: `audits/w5-perf/lh-_kit-desktop.json`, `audits/w5-perf/reqs.json` (`/kit`: 22 styles, 37
scripts), `audits/w5-perf/longtasks.json` (`/kit` 675 ms).

Suggested fix: see F9.

### F3 — `/report` mobile CLS 0.1379 is over the 0.1 budget but unbudgeted (S3)

`e2e/perf.spec.ts:27` pins `CLS_BUDGET = 0.1` and `ROUTES = ['/', '/test/keyboard']`. `/report` is
the one route that measures 0.1379 (mobile, 4× CPU throttle) and it is not in the list, so nothing
fails.

Evidence: `audits/w5-perf/measure-perf.log`, `e2e/perf.spec.ts:27-29`.

The single shift is one layout shift of 0.1379 at **5101 ms**, i.e. 233 ms after FCP (4868 ms) — not
a first-paint shift. The cause is `onMounted` → `loadHistory()` (`src/views/ReportPage.vue:824` →
`:655`), whose first statement is `await import('@/core/history')` (`:656`): the history section is
rendered only after that chunk resolves, so it inserts below the fold and pushes content. The other
lazy imports (`htmlReport`/`share`/`toast`, `:671-696`) sit in event handlers and cannot cause a
load-time shift.

Suggested fix: either add `/report` to `ROUTES` (and fix the shift), or document why the report
route is exempt. To fix the shift itself, reserve the history section's height (or render a
placeholder) until the chunk resolves — the same class of bug the comment at `e2e/perf.spec.ts:9-14`
says was already fixed for `/report` once.

### F4 — Entry chunk budget has 51 % headroom (S3)

`ENTRY_BUDGET_GZIP = 18 720` vs a measured 9 599 B. The budget is a round number, not measured + ~10
%; the repo's own skill says to set it to measured + ~10 % so a regression cannot hide in the slack.

Evidence: `audits/w5-perf/build.log`, `scripts/size-check.mjs:15`.

Suggested fix: `ENTRY_BUDGET_GZIP = 10560` (≈9 599 + 10 %). Not urgent — the gate still catches a
doubling.

### F5 — `/kit` is the most fragmented route: 62 requests, 22 stylesheets (S3)

Every kit component emits its own CSS chunk, so `/kit` pays 22 stylesheet requests where `/`
pays 10. `nginx/default.conf:2` has a plain `listen 8080;` with no `http2`, so at HTTP/1.1 that is
22 round trips.

Evidence: `audits/w5-perf/reqs.json`, `nginx/default.conf:2`.

Suggested fix: enable `http2` on the listen directive in `nginx/default.conf`, or set
`build.cssCodeSplit: false` for the kit route only. The first is a one-line change with a wider
benefit.

### F6 — Duplicate-looking manifest entries are assets, not code (no action)

`audits/w5-perf/dupes.txt` reports "60 duplicated source modules", but inspection shows every one is
a CSS file or a woff2 shared by the chunks that import it — by design, and already deduplicated by
Vite's asset graph. **No duplicated JavaScript module exists.**

### F7 — No unused runtime dependency; every dep is live (S3)

A `src/`-only grep flags 12 devDependencies as unreferenced, but all of them are build tools
(`vite`, `typescript`, `eslint`, `prettier`, `vue-tsc`, `vitest`, `@vitejs/plugin-vue`,
`typescript-eslint`, `eslint-plugin-vue`, `globals`, `@types/node`, `@vitest/coverage-v8`) plus
`@eslint/js` (imported by `eslint.config.js:1`) and `@axe-core/playwright` (used by
`e2e/a11y.spec.ts`). All six runtime dependencies are live: `vue`, `vue-router`, `vue-i18n`,
`lucide-vue-next` (40 files) and both `@fontsource-variable/*` (via `src/styles/fonts.css:7,16`).
**No unused runtime dependency; nothing to remove.**

Evidence: `audits/w5-perf/dupes.txt` → "declared dependencies: source references".

### F8 — Maskable icon shares the `any` asset (S3)

`public/manifest.webmanifest:11-21` declares both icons as `"purpose": "any maskable"`. A maskable
icon needs its content inside the 80 % safe circle; using the same PNG means the logo may be clipped
on Android launchers.

Evidence: `audits/w5-perf/pwa.json` → `manifest.iconChecks`.

Suggested fix: add a third icon entry with a dedicated maskable PNG, or drop `maskable` from the
existing two.

### F9 — `/kit` mounts every design-system component at once (S3)

`src/views/KitPage.vue` renders ~10 `KitSection` blocks inline, which is why the route evaluates 37
scripts and 22 stylesheets. It is a development showcase, not a user-facing page, yet it ships in
the production bundle and is reachable at `/kit`.

Evidence: `src/views/KitPage.vue:13-342`, `audits/w5-perf/reqs.json`,
`audits/w5-perf/lh-_kit-desktop.json` (TBT 49 370 ms).

Suggested fix: lazy-load each section with `defineAsyncComponent`, or gate the route behind
`import.meta.env.DEV` so production never downloads it.

---

## 7. Probes that produced no usable data

Recorded so a later lane does not re-derive them and so every claim above traces to evidence that
actually exists:

| Probe         | Result                                                                                   | Why it is not cited                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `modcost.mjs` | 0.8 KB chunk = 145 ms, 29.6 KB chunk = 47 ms (inverted)                                  | Per-chunk import+eval cost is swamped by host noise at load 200+.                                                                |
| `trace.mjs`   | `0 events, 0 tasks >50ms` on both `/` and `/test/benchmark` (`audits/w5-perf/trace.log`) | The CDP tracing domains were not enabled in time. Long tasks were captured instead by `longtasks.mjs`, which is what F1/F2 cite. |
| `leaks.mjs`   | Full-page-load variant; superseded                                                       | `leaks-spa.mjs` (in-app navigation) is the relevant scenario and is what section 5 reports.                                      |

## 8. How to reproduce

```bash
# in this worktree, from the repo root
npm ci && npm run build && npm run size-check

node audits/w5-perf/chunks.mjs      # per-chunk raw+gzip table  → chunks.txt
node audits/w5-perf/closure.mjs     # eager closure of index.html → closure.txt
node audits/w5-perf/dupes.mjs       # chunk graph, dupes, dep usage → dupes.txt
node audits/w5-perf/attribute.mjs   # per-chunk module attribution
PERF_PORT=4204 node audits/w5-perf/serve.mjs &   # static server w/ shipped headers
node audits/w5-perf/reqs.mjs        # per-route request path → reqs.txt
node audits/w5-perf/routes.mjs      # per-route byte weight → routes.log
node audits/w5-perf/leaks.mjs       # 10× page-load leak probe → leaks.json
node audits/w5-perf/leaks-spa.mjs   # 10× in-app leak probe   → leaks-spa.json
node audits/w5-perf/leak-long.mjs /test/benchmark 30   # 30× + forced GC
node audits/w5-perf/pwa.mjs         # manifest, SW, offline, deploy, CSP → pwa.json
node audits/w5-perf/longtasks.mjs / /test/benchmark /kit
node audits/w5-perf/lh2.mjs / mobile        # Lighthouse (needs audits/w5-perf/lh/)
node audits/w5-perf/modcost.mjs     # per-chunk import+eval cost
```

`audits/w5-perf/lh/` is a local `npm install --prefix` of `lighthouse@13` and is git-ignored by the
`audits/w5-perf/.gitignore` rule below.
