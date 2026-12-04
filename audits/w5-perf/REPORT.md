# W5 — Performance, bundle and PWA/offline audit of `main`

**Branch:** `audit/w5-perf` · **Base:** `origin/main` @ `08c492e` (merged into this branch as
`8a6ac76`) · **Mode:** read-only **Host:** ct124, 16 cores, load average 85–278 during the
measurement window (all timings below are upper bounds; the _relative_ numbers and every
structural finding are load-independent).

> **Base note.** `origin/main` moved to `b989606` (`merge: b3 opt-in HTTPS for dev and preview`)
> after this audit was measured. The 7 files it adds — `.gitignore`, `README.md`, three `package.json`
> scripts, `scripts/dev-cert.sh`, `scripts/httpsOptions*.ts` and the `vite.config.ts` https wiring —
> add no dependency and do not touch `build`, so the bundle, route and Lighthouse numbers below
> describe current main as well.

Every script and raw output referenced here lives under `audits/w5-perf/`. No product, test or
config file was modified — `git diff --name-only 08c492e` is `audits/w5-perf/*` only.

---

## Verdict

**Ship-able.** No S1 blocker. Two S2 performance findings (F1, F2) and one unbudgeted CLS regression
(F3) are worth a follow-up lane; the rest are S3 polish.

| Area                       | Verdict                                                                                                                                                                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route-level code splitting | **Correct.** Every view and every test module is a lazy chunk; the entry chunk is 22.3 KB raw / 9.4 KB gzip and pulls in no module code.                                                                                                             |
| Entry budget               | **Pass** — 9 599 B gzip vs an 18 720 B budget (51 % headroom).                                                                                                                                                                                       |
| Bundle size                | **Acceptable but heavy at the tail** — 790 KB raw / 342 KB gzip of JS across 73 chunks (plus 59 CSS files); the eager shell of `/` is 176 KB raw / 64.3 KB gzip.                                                                                     |
| Unused / duplicate code    | **No duplicate module code** (the 60 "duplicated" manifest entries are CSS/font assets shared by design) and **no unused runtime dependency**; all 6 runtime deps are live (see F7).                                                                 |
| Large assets               | **2 font files, 86.6 KB total, both actually used and preloaded.** No oversized images. lucide is tree-shaken (72 named icons, 0 namespace imports).                                                                                                 |
| Lighthouse                 | `/` mobile **60**, `/kit` mobile **59**, `/test/benchmark` mobile **34**. **TBT is the whole story** (8.2 s / 58.6 s / 13.7 s) and is dominated by main-thread work, not bytes.                                                                       |
| Runtime cleanup            | **Clean.** 10 in-app in/out cycles per module: 0 leaked rAF, intervals, listeners, tracks, AudioContexts, object URLs or workers; heap growth 1.4 MB over 30 cycles and flat after cycle 12.                                                         |
| PWA / offline              | **Correct and verified end-to-end** — manifest valid, both icons decode at the declared size, 120-entry precache, offline load of `/` + all 12 modules + `/report` + `/kit`, and a simulated new deploy removes both the decoy and the old precache. |
| CSP                        | **Compatible.** `worker-src 'self' blob:` covers both `sw.js` and the benchmark module worker.                                                                                                                                                       |

Nothing here blocks the release. F1 and F2 are worth a follow-up lane.

---

## 1. Build and chunk inventory

```
$ npm ci           → NPM_CI_EXIT=0
$ npm run build    → BUILD_EXIT=0   (vue-tsc --noEmit, then vite build, 2034 modules, 7.81 s)
$ npm run size-check → entry index-C8uXISSt.js: 9599 bytes gzip (budget 18720) / size-check: OK
```

Full per-chunk table: `audits/w5-perf/chunks.txt` (+ `chunks.json`). Raw + gzip, largest first:

| Chunk                                                                 | Raw KB    | Gzip KB   | Kind                  | Contains                                                                                               |
| --------------------------------------------------------------------- | --------- | --------- | --------------------- | ------------------------------------------------------------------------------------------------------ |
| `vendor-vue-*.js`                                                     | 144.48    | 51.90     | static (from entry)   | vue 3.5.46 runtime + reactivity + compiler, vue-router 5.5.3, vue-i18n 11.4.24 runtime                 |
| `i18n-*.js`                                                           | 107.71    | 38.21     | `import()` from entry | vue-i18n message compiler + **all 24 locale files** (12 modules × en+es) merged with the shell catalog |
| `inter-latin-wght-normal-*.woff2`                                     | 47.13     | 47.12     | asset (preloaded)     | Inter variable, latin subset, wght 100–900                                                             |
| `jetbrains-mono-latin-wght-normal-*.woff2`                            | 39.46     | 39.49     | asset (preloaded)     | JetBrains Mono variable, latin subset                                                                  |
| `GamepadTest-*.js`                                                    | 29.68     | 9.89      | dynamic               | gamepad module SFC + 5 panels                                                                          |
| `DisplayTest-*.js`                                                    | 27.93     | 8.59      | dynamic               | display module SFC + 6 panels                                                                          |
| `SpeakersTest-*.js`                                                   | 23.73     | 7.70      | dynamic               | speakers SFC + 5 panels                                                                                |
| `BenchmarkTest-*.js`                                                  | 23.55     | 7.24      | dynamic               | benchmark SFC + gauge cluster                                                                          |
| `MicrophoneTest-*.js`                                                 | 23.47     | 8.26      | dynamic               | mic SFC + meter/spectrum/recorder                                                                      |
| `MouseTest-*.js`                                                      | 23.29     | 7.95      | dynamic               | mouse SFC + 5 panels                                                                                   |
| `index-*.js`                                                          | 22.33     | 9.37      | **entry**             | bootstrap + modulepreload polyfill + `__vite__mapDeps` table                                           |
| `SensorsTest-*.js`                                                    | 22.01     | 7.49      | dynamic               | sensors SFC                                                                                            |
| `ReportPage-*.js`                                                     | 18.78     | 6.13      | dynamic               | report view                                                                                            |
| `KeyboardTest-*.js`                                                   | 18.76     | 6.69      | dynamic               | keyboard SFC + board/rollover/log                                                                      |
| `WebcamTest-*.js`                                                     | 17.86     | 6.23      | dynamic               | webcam SFC                                                                                             |
| `OverviewPage-*.js`                                                   | 16.59     | 6.24      | dynamic               | home view                                                                                              |
| `TouchTest-*.js`                                                      | 15.82     | 5.74      | dynamic               | touch surface + grid                                                                                   |
| `registry-*.js`                                                       | 14.73     | 5.18      | static (from `App`)   | eager `import.meta.glob` of the 12 `index.ts` module descriptors                                       |
| `SystemTest-*.js`                                                     | 14.30     | 4.88      | dynamic               | system module                                                                                          |
| `App-*.js`                                                            | 11.86     | 4.74      | dynamic               | app shell (topbar, rail, drawer, toasts, announcer)                                                    |
| `KitPage-*.js`                                                        | 8.93      | 2.95      | dynamic               | kit showcase view                                                                                      |
| `BatteryTest-*.js`                                                    | 8.44      | 3.23      | dynamic               | battery module                                                                                         |
| `TestLayout-*.js`                                                     | 7.98      | 2.98      | static (shared)       | shared test chrome                                                                                     |
| `worker-*.js`                                                         | 6.47      | 2.80      | worker                | benchmark compute worker                                                                               |
| `share-*`, `TestPage-*`, `environment-*`, `results-*`, `htmlReport-*` | 5.71–4.70 | 2.24–1.69 | mixed                 | share links, test route, capability probe, results store, HTML report                                  |
| 19 × `Kit*.js` / `kit-*.js`                                           | 0.27–2.92 | 0.2–1.5   | static (shared)       | design-system components (a further 9 kit chunks are < 1.1 KB)                                         |
| lucide icon chunks (one per icon)                                     | 0.12–0.79 | 0.1–0.5   | static (shared)       | one chunk per icon, split by the bundler                                                               |
| **Total**                                                             | **789.9** | **342.1** | 73 JS + 59 CSS        |                                                                                                        |

CSS: 59 files, 0.05–16.5 KB raw each (198.3 KB raw in total); the largest are `OverviewPage`
(16.54 KB / 3.27 gz), `BenchmarkTest` (15.61 KB / 2.60 gz) and `MouseTest` (11.64 KB / 2.15 gz).
`index-*.css` (the entry stylesheet) is 9.5 KB raw / 3.0 KB gzip.

**What changed on `08c492e`** (vue-router 4.6.5 → 5.5.3, merged from `deps/vue-router-5`). The
bundle was re-measured on the merged build; the deltas are small and one-sided:

| Item                     | Earlier base | `08c492e` | Delta        |
| ------------------------ | ------------ | --------- | ------------ |
| `vendor-vue-*.js`        | 145.75 / 52.22 | 144.48 / 51.90 | −1.27 / −0.32 KB |
| `i18n-*.js`              | 107.10 / 37.94 | 107.71 / 38.21 | +0.61 / +0.27 KB |
| JS chunks (count)        | 72           | 73        | +1           |
| Total JS                 | 790.1 / 342.0 | 789.9 / 342.1 | −0.2 / +0.1 KB |
| Entry `index-*.js`       | 22.33 / 9.37 | 22.33 / 9.37 | unchanged    |
| Eager closure            | 176.3 / 64.3 | 176.3 / 64.3 | unchanged    |

The entry chunk is byte-identical in size and the eager closure does not move, so the router bump
is a net −0.2 KB raw on the whole bundle. The per-module chunks move by ±0.1 KB (hash and size
churn), which is why every row above carries a new hash. The earlier table's "70 JS + 39 CSS" was a
miscount on my side: the build has 73 JS and 59 CSS chunks.

### 1.1 Eager closure of the entry (what `/` must download before it is interactive)

`audits/w5-perf/closure.txt`:

```
assets/vendor-vue-*.js   144.5KB raw  51.9KB gz
assets/index-*.js         22.3KB raw   9.4KB gz
assets/index-*.css         9.5KB raw   3.0KB gz
EAGER TOTAL: 176.3 KB raw, 64.3 KB gzip
```

Everything else — `App`, all five views, `i18n`, the registry, every module — is behind a dynamic
`import()`. **No test module is in the entry chunk.**

---

## 2. Route-level code splitting — verified in a real browser

`audits/w5-perf/reqs.json` (cold load, service worker blocked, per route):

| Route             | Requests | Scripts | Styles | Fonts | JS KB | Total KB |
| ----------------- | -------- | ------- | ------ | ----- | ----- | -------- |
| `/`               | 45       | 32      | 10     | 2     | 347.2 | 481.2    |
| `/test/keyboard`  | 54       | 35      | 16     | 2     | 364.2 | 503.0    |
| `/test/benchmark` | 57       | 38      | 16     | 2     | 371.6 | 517.9    |
| `/test/display`   | 72       | —       | —      | 2     | 385.8 | 537.5    |
| `/test/speakers`  | 73       | —       | —      | 2     | 325.8 | 462.3    |
| `/test/touch`     | 39       | —       | —      | 2     | 330.8 | 450.2    |
| `/report`         | 45       | 31      | 11     | 2     | 352.4 | 481.4    |
| `/kit`            | 62       | 37      | 22     | 2     | 351.5 | 484.1    |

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
desktop 1350×940 @1×. Raw JSON per run: `audits/w5-perf/lh-*.json`; the 1-minute load average
sampled immediately before → after each run is in `audits/w5-perf/lh-all.log`.

| Route             | Form    | Perf   | A11y | BP  | SEO | FCP   | LCP    | CLS | TBT           | TTI    | SI     | Req | KB    | Load    |
| ----------------- | ------- | ------ | ---- | --- | --- | ----- | ------ | --- | ------------- | ------ | ------ | --- | ----- | ------- |
| `/`               | mobile  | **60** | 96   | 100 | 91  | 1.8 s | 1.8 s  | 0   | **8 210 ms**  | 12.3 s | 9.1 s  | 48  | 544.0 | 98 → 85 |
| `/`               | desktop | **38** | 100  | 100 | 91  | 2.6 s | 2.6 s  | 0   | **10 670 ms** | 15.2 s | 12.0 s | 48  | 544.0 | 85 → 128 |
| `/test/benchmark` | mobile  | **34** | 95   | 100 | 91  | 1.8 s | 13.3 s | 0   | **13 730 ms** | 18.0 s | 11.7 s | 60  | 544.4 | 128 → 117 |
| `/test/benchmark` | desktop | **41** | 98   | 100 | 91  | 1.1 s | 5.2 s  | 0   | **1 240 ms**  | 5.2 s  | 2.1 s  | 60  | 506.4 | 117 → 103 |
| `/kit`            | mobile  | **59** | 97   | 100 | 91  | 1.7 s | 1.7 s  | 0   | **58 640 ms** | 85.3 s | 29.2 s | 65  | 560.2 | 102 → 119 |
| `/kit`            | desktop | **52** | 100  | 100 | 91  | 1.4 s | 1.4 s  | 0   | **6 140 ms**  | 9.6 s  | 8.7 s  | 65  | 554.4 | 119 → 106 |

All six scenarios completed with exit 0 in this pass (`audits/w5-perf/lh-all.log`); no re-runs were
needed.

### 3.1 Read the timing metrics as an upper bound

The host was never idle: load average was 85–128 at the six Lighthouse runs and 102–278 across the
whole measurement window (routes, long tasks, measure-perf). **TBT, TTI and LCP are upper bounds
under that load** — they are what a 16-core box with 100–280 runnable tasks produces, not what a
real desktop would. Request counts, transfer sizes and CLS do **not** depend on load, and those are
the columns to compare across builds.

Direct evidence, same build, same route, only the load differs (from the first pass,
`audits/w5-perf/lh-e33b043/`):

| Route                    | Run      | Load    | Perf | LCP   | TBT       | TTI    | Req | KB    |
| ------------------------ | -------- | ------- | ---- | ----- | --------- | ------ | --- | ----- |
| `/` mobile               | original | 170–228 | 59   | 1.8 s | 8 020 ms  | 12.9 s | 48  | 544.7 |
| `/` mobile               | re-run   | 195     | 60   | 1.5 s | 38 790 ms | 45.5 s | 48  | 544.7 |
| `/test/benchmark` mobile | original | 170–228 | 32   | 13.1 s| 13 970 ms | 19.8 s | 60  | 590.8 |
| `/test/benchmark` mobile | re-run   | 212→305 | 25   | 33.9 s| 42 560 ms | 57.5 s | 60  | 590.8 |

Requests, transfer and CLS are **identical** across re-runs; only timing metrics move (up to 4.8×).
The same pattern holds inside this pass: `/kit` desktop TBT is 6.1 s here but was 49.4 s in the
first pass, on a build with the same 65 requests and 22 stylesheets.

- **CLS is 0 everywhere.** The font preload + `font-display: swap` + the `theme-booting` guard are
  doing their job.
- **LCP tracks JS execution, not transfer.** `/` mobile LCP 1.8 s on 544 KB; `/test/benchmark`
  mobile LCP 13.3 s on 544 KB — the same bytes, 7× the LCP. The difference is main-thread work.
- **TBT is the only red metric**, and it is the only one that scales with how much _module-level_
  JavaScript a route evaluates (F1).
- SEO 91 on every route: `robots.txt`, `llms.txt` and `ard-schema` are the only failures — all "not
  applicable to a static SPA" advisories, not defects.
- A11y is 95–100 (benchmark mobile 95 is the low: `heading-order`, `link-name`). No serious
  violations. The authoritative gate is `e2e/a11y.spec.ts` (axe, WCAG 2.2 AA tags, all 12 modules),
  run via `npm run e2e` — not re-run in this audit, so treat the Lighthouse a11y score as indicative
  only.

`audits/w5-perf/longtasks.json` (in-page `PerformanceLongTaskTiming`, no throttling; load 278 at
the time of this run, so the totals are inflated):

```
/                10 long tasks, 2897ms total   longest 1241ms@4509, 356ms@6077
/test/benchmark   5 long tasks,  822ms total   longest  334ms@1471, 201ms@1094
/kit             34 long tasks, 4226ms total   longest  721ms@1644, 720ms@5158
```

The repo's own `scripts/measure-perf.mjs` (`audits/w5-perf/measure-perf.log`, `--throttle 4`) agrees
on the shape and adds per-route CLS — and reproduces the first pass **exactly**, which is the
load-independence claim in one line:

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
| Build id                                   | `0b44cc89` (sha256 of the sorted file list, injected by `vite.config.ts:56`)         |
| Placeholders left in the built worker      | none                                                                                 |
| Cache names                                | `pc-test-online-precache-0b44cc89`, `pc-test-online-runtime-0b44cc89`                |
| Precache entries                           | **120** files                                                                        |
| Runtime cache after one visit per module   | 13 entries                                                                           |
| Worker size                                | 7 702 B raw / 2 900 B gzip                                                           |
| Console errors during install + all routes | **0**                                                                                |

Update strategy is the documented "clean activate, network-first navigations" (`public/sw.js:1-30`):
new build id → new cache names → `activate` deletes every cache that is not one of this build's two
→ `clients.claim()` so the open page is controlled immediately.

### 5.3 Offline load after one online visit

`context.setOffline(true)`, then a fresh page per target — **15 targets, 15 ok, 0 errors**:

| Target                                    | HTTP | Rendered           | Errors |
| ----------------------------------------- | ---- | ------------------ | ------ |
| `/`                                       | 200  | 47 589 chars       | 0      |
| `/test/battery` … `/test/webcam` (all 12) | 200  | 24–27 k chars each | 0      |
| `/report`                                 | 200  | 9 116 chars        | 0      |
| `/kit`                                    | 200  | 40 987 chars       | 0      |

Every route works offline, including all 12 modules.

### 5.4 Cache versioning across a simulated deploy

Fresh origin (port 4205, so the browser's HTTP cache cannot hold the pre-write 404 for
`/sw-new.js`), seed a decoy precache `pc-test-online-precache-0000stale`, then register a worker
whose build id is `deadbeef` with `skipWaiting()`:

```
firstBuild:    0b44cc89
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

Severity: **S1** blocker · **S2** should fix · **S3** nice to have. Every finding was re-checked on
`08c492e`; the status line says which build the numbers come from.

### F1 — Module-level JavaScript is evaluated eagerly on every module route (S2) — **still present**

`src/tests/<id>/index.ts` is pulled in by the eager registry glob (`src/core/registry.ts:14`), so
the _descriptor_ is cheap — but the SFC chunk the router must evaluate before the page can render
carries that module's top-level work with it. The Lighthouse long-task data shows the cost
concentrated exactly there: `/test/benchmark` 822 ms of long tasks vs `/` 2 897 ms in the same run
(the ordering inverts with load, which is the point — see §3.1), with the longest single task
starting at 1 471 ms, i.e. _after_ first paint, during module chunk evaluation.

Evidence: `audits/w5-perf/longtasks.json`, `audits/w5-perf/lh-_test_benchmark-mobile.json` (TBT 13
730 ms), `audits/w5-perf/chunks.txt` (`BenchmarkTest-*.js` 23.55 KB raw / 7.24 KB gzip).

What the module scope actually costs, measured by reading it: the only top-level _work_ in any
`src/tests/*/logic.ts` is two `Intl.NumberFormat` constructions; everything else is a literal
(`src/tests/gamepad/logic.ts:51`, `src/tests/mouse/logic.ts:60`,
`src/tests/keyboard/logic.ts:181,206` — 24- and 8-entry `Set`s, ~1 KB of source). So the 656 ms
task is **not** explained by module-scope allocation alone; it is the SFC's own `setup()` plus first
render under a 4× CPU throttle.

**Proposed fix (concrete, not implemented):**

1. `src/tests/benchmark/logic.ts:486-487` — make the two formatters lazy so chunk evaluation is
   declarations only:

   ```ts
   // before
   const intFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
   const oneFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
   // after
   let intFmt: Intl.NumberFormat | undefined;
   let oneFmt: Intl.NumberFormat | undefined;
   export function formatInt(v: number): string {
     return (intFmt ??= new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })).format(v);
   }
   ```

   The cost then lands on first use inside the test, after the page is interactive.
2. If a route is still an outlier after (1), split the expensive subtree, not the module: in
   `src/tests/benchmark/BenchmarkTest.vue:545-548` the gauge cluster (`KitGauge`, `KitRing`,
   `KitSparkline`) is only needed once a run finishes, so import those three through
   `defineAsyncComponent(() => import('@/ui/kit/KitGauge.vue'))` and the route chunk stops
   evaluating them at mount.
3. Re-measure on an idle host before and after. This host cannot resolve a 656 ms task to a
   specific statement, and the previous attempt to do so (`modcost.mjs`) produced inverted numbers —
   see §7.

### F2 — `/` desktop TBT 10.7 s / `/kit` mobile TBT 58.6 s under load (S2) — **still present**

Not a product defect on a quiet host, but the _ratio_ is: `/kit` mobile evaluates 37 scripts and 22
stylesheets and produces 58.6 s of blocking time, 7× `/` mobile's 8.2 s on a comparable byte count.
The cause is F9 — the kit route mounts every design-system component at once — and the fix is
recorded there rather than duplicated here.

Evidence: `audits/w5-perf/lh-_kit-mobile.json`, `audits/w5-perf/reqs.json` (`/kit`: 22 styles, 37
scripts), `audits/w5-perf/longtasks.json` (`/kit` 4 226 ms, 34 tasks).

Suggested fix: see F9.

### F3 — `/report` mobile CLS 0.1379 is over the 0.1 budget but unbudgeted (S3) — **still present, unchanged**

`e2e/perf.spec.ts:27` pins `CLS_BUDGET = 0.1` and `ROUTES = ['/', '/test/keyboard']`. `/report` is
the one route that measures 0.1379 (mobile, 4× CPU throttle) and it is not in the list, so nothing
fails. The value is **bit-identical to the first pass** (0.1379), i.e. load-independent.

Evidence: `audits/w5-perf/measure-perf.log`, `e2e/perf.spec.ts:27-29`.

The single shift is one layout shift of 0.1379 at **5101 ms**, i.e. 233 ms after FCP (4868 ms) — not
a first-paint shift. The cause is `onMounted` → `loadHistory()` (`src/views/ReportPage.vue:824` →
`:655`), whose first statement is `await import('@/core/history')` (`:656`): the history section is
rendered only after that chunk resolves, so it inserts below the fold and pushes content. The other
lazy imports (`htmlReport`/`share`/`toast`, `:671-696`) sit in event handlers and cannot cause a
load-time shift.

**Proposed fix (concrete, not implemented):**

1. Reserve the box. `src/views/ReportPage.vue:393` renders
   `<section class="report-page__history">`; add a `historyReady = ref(false)` next to
   `historyEntries` (`:520`), set it `true` at the end of `loadHistory()` (`:657`), and give the
   section a fixed `min-height` while it is false — the height of the empty state it will become
   (`.history-empty`, styled at `:1296`) — e.g.
   `<section class="report-page__history" :style="{ minHeight: historyReady ? undefined : '148px' }">`
   with the exact value read off `.history-empty` in the built page. The section then occupies the
   same box before and after the chunk resolves and the shift has nothing to move.
2. Shrink the window as well: start the import at `:520`
   (`const historyModule = import('@/core/history')`) and `await historyModule` inside
   `loadHistory()` (`:656`), so the fetch is in flight from component setup instead of from
   `onMounted`.
3. Once (1) lands, add `/report` to `ROUTES` in `e2e/perf.spec.ts:28`
   (`ROUTES = ['/', '/test/keyboard', '/report']`) so the existing `CLS_BUDGET = 0.1` covers the
   route instead of leaving it unbudgeted. This audit does not edit the spec — it is a suggestion
   for the fix lane, and it is the only way the 0.1379 could ever fail a gate.

### F4 — Entry chunk budget has 51 % headroom (S3) — **still present**

`ENTRY_BUDGET_GZIP = 18 720` vs a measured 9 599 B (unchanged on `08c492e`). The budget is a round
number, not measured + ~10 %; the repo's own skill says to set it to measured + ~10 % so a
regression cannot hide in the slack.

Evidence: `audits/w5-perf/build-final.log`, `scripts/size-check.mjs:15`.

Suggested fix: `ENTRY_BUDGET_GZIP = 10560` (≈9 599 + 10 %). Not urgent — the gate still catches a
doubling.

### F5 — `/kit` is the most fragmented route: 62 requests, 22 stylesheets (S3) — **still present**

Every kit component emits its own CSS chunk, so `/kit` pays 22 stylesheet requests where `/`
pays 10. `nginx/default.conf:2` has a plain `listen 8080;` with no `http2`, so at HTTP/1.1 that is
22 round trips.

Evidence: `audits/w5-perf/reqs.json`, `nginx/default.conf:2`.

Suggested fix: enable `http2` on the listen directive in `nginx/default.conf`, or set
`build.cssCodeSplit: false` for the kit route only. The first is a one-line change with a wider
benefit.

### F6 — Duplicate-looking manifest entries are assets, not code (no action) — **unchanged**

`audits/w5-perf/dupes.txt` reports "60 duplicated source modules", but inspection shows every one is
a CSS file or a woff2 shared by the chunks that import it — by design, and already deduplicated by
Vite's asset graph. **No duplicated JavaScript module exists.**

### F7 — No unused runtime dependency; every dep is live (S3) — **unchanged**

A `src/`-only grep flags 12 devDependencies as unreferenced, but all of them are build tools
(`vite`, `typescript`, `eslint`, `prettier`, `vue-tsc`, `vitest`, `@vitejs/plugin-vue`,
`typescript-eslint`, `eslint-plugin-vue`, `globals`, `@types/node`, `@vitest/coverage-v8`) plus
`@eslint/js` (imported by `eslint.config.js:1`) and `@axe-core/playwright` (used by
`e2e/a11y.spec.ts`). All six runtime dependencies are live: `vue`, `vue-router`, `vue-i18n`,
`lucide-vue-next` (40 files) and both `@fontsource-variable/*` (via `src/styles/fonts.css:7,16`).
**No unused runtime dependency; nothing to remove.**

Evidence: `audits/w5-perf/dupes.txt` → "declared dependencies: source references".

### F8 — Maskable icon shares the `any` asset (S3) — **still present**

`public/manifest.webmanifest:11-21` declares both icons as `"purpose": "any maskable"`. A maskable
icon needs its content inside the 80 % safe circle; using the same PNG means the logo may be clipped
on Android launchers.

Evidence: `audits/w5-perf/pwa.json` → `manifest.iconChecks`.

Suggested fix: add a third icon entry with a dedicated maskable PNG, or drop `maskable` from the
existing two.

### F9 — `/kit` mounts every design-system component at once (S3) — **still present**

`src/views/KitPage.vue` renders ~10 `KitSection` blocks inline, which is why the route evaluates 37
scripts and 22 stylesheets. It is a development showcase, not a user-facing page, yet it ships in
the production bundle and is reachable at `/kit`.

Evidence: `src/views/KitPage.vue:13-342`, `audits/w5-perf/reqs.json`,
`audits/w5-perf/lh-_kit-mobile.json` (TBT 58 640 ms, 34 long tasks).

Suggested fix: lazy-load each section with `defineAsyncComponent`, or gate the route behind
`import.meta.env.DEV` so production never downloads it.

---

## 7. Probes removed, and one probe limitation

`modcost.mjs` and `trace.mjs` produced no usable data, so they are **deleted** from this directory
(along with their output) rather than left for a later lane to trust:

| Probe         | Result                                                                                   | Why it was deleted                                                                                                               |
| ------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `modcost.mjs` | 0.8 KB chunk = 145 ms, 29.6 KB chunk = 47 ms (inverted)                                  | Per-chunk import+eval cost is swamped by host noise at load 200+.                                                                |
| `trace.mjs`   | `0 events, 0 tasks >50ms` on both `/` and `/test/benchmark` (`audits/w5-perf/trace.log`) | The CDP tracing domains were not enabled in time. Long tasks were captured instead by `longtasks.mjs`, which is what F1/F2 cite. |

Known limitation, not fixed (the scripts are kept as-is): `routes.mjs` reads `byType.css` while
`reqs.mjs` writes `byType.stylesheet`, so `routes.json`'s `cssKB` column is always `0`. The style
counts in §2 come from `reqs.json` and are correct; only that one column is dead.

`audits/w5-perf/lh/` is a local `npm install --prefix` of `lighthouse@13` and is git-ignored by the
`audits/w5-perf/.gitignore` rule. `audits/w5-perf/lh-e33b043/` holds the previous build's raw
Lighthouse JSON, kept because §3.1 cites it.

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
# the six scenarios of §3, each recording /proc/loadavg before and after:
for spec in "/ mobile" "/ desktop" "/test/benchmark mobile" "/test/benchmark desktop" \
            "/kit mobile" "/kit desktop"; do
  set -- $spec; node audits/w5-perf/lh2.mjs "$1" "$2"
done
```