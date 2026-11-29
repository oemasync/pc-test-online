# pc-test-online architecture

## Overview

Single-package Vue 3 + TypeScript app. Test modules are discovered via a plugin-style registry.

## Core contract

### Types (`src/core/types.ts`)

- `TestStatus = 'pending' | 'running' | 'passed' | 'failed' | 'skipped'`
- `TestResult { id; status; startedAt?; finishedAt?; durationMs; details: Record<string,string|number|boolean>; note? }`
- `TestModule { id; order; icon; titleKey; descriptionKey; component; isSupported? }`

`component` is `() => Promise<Component | { default: Component }>`.

`icon` is a single emoji (or short text) rendered as-is in the overview grid card.

### Registry (`src/core/registry.ts`)

Discovers modules with `import.meta.glob('../tests/*/index.ts', { eager: true })`. Each module's `index.ts` default-exports a `TestModule`. Adding a module requires no shared-file edits.

Validation: duplicate `id` or an `id` that does not match its directory name throws.

### Locales

Per module `src/tests/<id>/locales/{en,es}.json`, merged under `tests.<id>` by `src/i18n/` via `import.meta.glob`. Shell strings live in `src/i18n/locales/{en,es}.json`.

Convention keys:

- `tests.<id>.title`
- `tests.<id>.description`

### Routes

`/` overview grid, `/test/:id` one test, `/summary` results. Unknown id renders 404. Prev/next follow `order`.

### Results store (`src/core/results.ts`)

Exports: `TestStatus`, `TestResult`, `Metric`, `MetricValue`, `Tone`, `Suggestion`, `Verdict`, plus functions:

Semantics:
- `enter(id)`: first visit sets status 'running' and startedAt; always increments visits, sets activeSince=now, tracks currentId. No-op status change if already concluded. If already active, first calls leave(id) to accrue elapsed time.
- `leave(id)`: if active, adds (now-activeSince) to activeMs and clears activeSince; clears currentId when it matches. Safe to call when inactive.
- `leaveAll()`: leaves every active test (used on page hide).
- `attachVisibilityTracking()`: installs a document visibilitychange listener (hidden → leaveAll, visible → resume currentId without incrementing visits); returns cleanup. Not called at import time.
- `resume(id)` (internal): restarts activeSince for currentId on tab return; no visit increment.
- `start(id)`: resets the result to pending then calls enter (used by Retest).
- `pass/fail/skip(id, ..., opts?)`: conclude with durationMs=activeTime at that moment; keep metrics; accept optional metrics via opts.
- `setMetrics(id, metrics)`: replace metrics array; validates unique keys (throws in dev, keeps last in prod).
- `upsertMetric(id, metric)`: merge/replace a single metric by key.
- `suggest(id, suggestion|null)`: stores or clears an automatic verdict suggestion (never concludes).
- `elapsed(id)`/`activeTime(id)`: activeMs plus live (now-activeSince) when active.
- `concludedCount()`: passed+failed+skipped count.
- `progress(moduleIds)`: { done, total, ratio } where done = concluded among given ids.
- `useResults()`: readonly computed of all results.

Persistence: sessionStorage key `pc-test-online:results`. Validation accepts new optional fields.

### Score (`src/core/score.ts`)

`HealthScore`, `computeScore(results, moduleIds)`.

Semantics: denominator = passed+failed (skipped/pending/running excluded); null when no pass/fail. Grade thresholds: A>=90, B>=75, C>=60, D>=40, else F. score = round(passed/total*100). Returns { score: number|null, grade: string, passed, failed, skipped, total }.

### Environment (`src/core/environment.ts`)

`EnvironmentInfo`, `getEnvironment()`, `detectCapability(id)`, `detectCapabilities(ids?)`, `capabilityMessageKey(state)`, `isUsable(state)`.

Semantics: CapabilityState = 'available' | 'needs-permission' | 'denied' | 'unsupported' | 'insecure-context' | 'not-detected'. Examples: camera 'insecure-context' on http://, 'needs-permission' before grant, 'denied' after block, 'not-detected' when no gamepad connected. isUsable(state) true only for 'available'. capabilityMessageKey(state) returns i18n key under capability.state.*. getEnvironment() returns OS/browser/device info. detectCapabilities(ids?) runs all or given ids.

### Report (`src/core/report.ts`)

`Report`, `ReportV2`, `buildReport()`, `buildReportV2()`, `exportJson(filename?)`.

Semantics: ReportV2 includes schemaVersion, generatedAt, environment, results array, score, metrics, suggestions, history comparison. buildReport (v1) keeps legacy shape. exportJson downloads JSON file. Report includes notes; share payload strips notes.

### Share (`src/core/share.ts`)

`encodeShare(report)`, `decodeShare(payload)`, `shareUrl(payload, origin?)`.

Semantics: encodeShare compresses ReportV2 to gzip then base64url; if CompressionStream unavailable falls back to `u.` + base64url uncompressed. decodeShare reverses; returns null on invalid. shareUrl builds URL with ?s=payload. Privacy: strips notes before encoding.

### HTML report (`src/core/htmlReport.ts`)

`escapeHtml(value)`, `renderHtmlReport(report, t, locale)`, `downloadHtmlReport(report, t, locale)`.

### History (`src/core/history.ts`)

`HistoryEntry`, `saveToHistory(report)`, `listHistory()`, `removeFromHistory(id)`, `clearHistory()`, `compareWithPrevious(current)`.

Semantics: localStorage key `pc-test-online:history`, max 10 entries newest-first. compareWithPrevious returns deltas vs previous session. saveToHistory appends.

Metric labelKey convention: `tests.<id>.metrics.<key>`. Example:
```
setMetrics('microphone', [{ key: 'peak', labelKey: 'tests.microphone.metrics.peak', value: -3.2, unit: 'dBFS', tone: 'success' }])
suggest('microphone', { verdict: 'pass', reasonKey: 'tests.microphone.suggest.signalOk' })
```

### Shared UI (`src/ui/`)

`TestLayout.vue`, `DeviceSelect.vue`, `PermissionPrompt.vue`, `StatusLight.vue`, `StatTile.vue`.

`TestLayout` props:

- `testId: string`
- `title: string`
- `details?: Record<string, string | number | boolean>` passed to pass/fail/skip.
- `canPass?: boolean` (default true) disables Pass until criteria met.

Action buttons: Pass, Fail, Skip, Retest. Fail reveals a note textarea; confirming calls `fail(id, details, note)`.

### Lib (`src/lib/`)

`media.ts`: `getUserMedia` wrapper mapping to `MediaErrorKind`; `useDevices(kind)`; `useMediaStream()` (stops all tracks on stop and unmount). `audio.ts`: shared `AudioContext` resumed on user gesture.

## Module author guide

### Minimal module

`src/tests/example/index.ts`:

```ts
import type { TestModule } from '@/core/types'

const mod: TestModule = {
  id: 'example',
  order: 50,
  icon: '🧪',
  titleKey: 'tests.example.title',
  descriptionKey: 'tests.example.description',
  component: () => import('./ExampleTest.vue'),
}

export default mod
```

`src/tests/example/ExampleTest.vue`:

```vue
<template>
  <TestLayout
    test-id="example"
    :title="t('tests.example.title')"
    :details="details"
    :can-pass="passed"
  >
    <p>{{ t('tests.example.body') }}</p>
    <template #instructions>{{ t('tests.example.instructions') }}</template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import TestLayout from '@/ui/TestLayout.vue'

const { t } = useI18n()
const count = ref(0)
const passed = computed(() => count.value >= 1)
const details = computed(() => ({ count: count.value }))
</script>
```

`src/tests/example/locales/en.json`:

```json
{
  "title": "Example test",
  "description": "An example module.",
  "body": "Do the thing.",
  "instructions": "Follow the steps."
}
```

`src/tests/example/locales/es.json`:

```json
{
  "title": "Prueba de ejemplo",
  "description": "Un módulo de ejemplo.",
  "body": "Haz la cosa.",
  "instructions": "Sigue los pasos."
}
```

## Device helpers

- `useMediaStream()` / `useDevices(kind)` / `getAudioContext()` / `resumeAudioContext()` / `PermissionPrompt`.

## E2E conventions

- Playwright: Chromium with `--use-fake-device-for-media-stream` and `--use-fake-ui-for-media-stream`.
- webServer: `npm run build && npm run preview` on port 4173.
- Shell guarantees `data-testid`s: `pass-button`, `fail-button`, `skip-button`, `reset-button`, `export-button`, `retest-button`, `fail-confirm-button`, `status-light-<id>` (with `data-status`).
- Reach a module at `/test/<id>`.
- Set `E2E_PORT` env var to run on a non-default port (default 4173).
- reuseExistingServer is false: parallel workers must not share a preview server.

## Theme tokens (only allowed colours)

Light (`:root`) and dark (`[data-theme='dark']`) define the complete semantic token set. Modules may use only these variables; no alias names.

- `--bg`
- `--text`
- `--text-secondary`
- `--border`
- `--surface`
- `--color-danger`
- `--color-warning`
- `--color-warning-bg`
- `--color-success`
- `--color-accent`
- `--color-text-muted`

## Bundle and PWA

### Code splitting

Non-overview routes (`/test/:id`, `/summary`, 404) are lazy-loaded via dynamic `import()` in
`src/router.ts`. The overview keeps its module metadata eager through the registry, so rendering
the grid needs no module component code. Vendor chunks (`vendor-vue`) are split in
`vite.config.ts`.

### Service worker cache strategy and update behaviour

`public/sw.js` is hand-written and registered in `src/main.ts` only in production builds.

- Precache: the app shell list is injected at build time by the `precache-manifest` Vite plugin.
- Hashed assets: cache-first from the runtime cache, populated on miss.
- Navigations: network-first, caching only `ok` responses; offline falls back to the cached
  navigation or `/index.html`.
- Cross-origin requests and media streams (video/audio destinations, `Range` requests, blob/
  mediastream URLs) are never cached.
- Cache names include a build hash derived from the sorted precache list, so a new build creates
  new caches and `activate` deletes the previous build's caches.
- The worker does **not** call `skipWaiting()`. A new worker waits for existing tabs to close
  before activating, avoiding broken lazy chunks after a deploy. `clients.claim()` runs on
  activate (safe for the first install). `src/router.ts` registers `router.onError` to detect a
  failed dynamic import and reload once via `window.location.assign`, guarded by `sessionStorage`
  against loops.

### Precache plugin

`vite.config.ts` defines a small `precache-manifest` plugin (`apply: 'build'`) that walks `dist`,
excludes `sw.js`, source maps and the `.vite/` directory, sorts the remaining files, computes a
short SHA-256 of the list, rewrites `public/sw.js`'s `__PRECACHE_MANIFEST__` placeholder with the
JSON file list and `__BUILD_VERSION__` placeholders with the hash.

### Size budget

`scripts/size-check.mjs` (npm script `size-check`) reads `dist/.vite/manifest.json` to find the
`isEntry` chunk(s) and fails if any entry chunk exceeds 27000 bytes gzip, or any file under
`dist/assets` exceeds 150 kB gzip. CI runs it after the build step.

## Testing helpers

Use `src/test-utils/mount.ts` `mountWithPlugins` to mount components with i18n and router.

## Unsupported modules

An unsupported module is shown greyed with a generic `t('buttons.unsupported')` message and a one-click Skip. It is never hidden silently.
