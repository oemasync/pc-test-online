# pc-test-online architecture

## Overview

Single-package Vue 3 + TypeScript app. Test modules are discovered via a plugin-style registry.

## Core contract

### Types (`src/core/types.ts`)

```ts
export type TestStatus = 'pending' | 'running' | 'passed' | 'failed' | 'skipped'
export type MetricValue = string | number | boolean | null
export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'
export interface Metric {
  key: string
  labelKey: string
  value: MetricValue
  unit?: string
  tone?: Tone
  hintKey?: string
}
export type Verdict = 'pass' | 'fail'
export interface Suggestion {
  verdict: Verdict
  reasonKey: string
  params?: Record<string, string | number>
}
export type CapabilityId =
  | 'camera'
  | 'microphone'
  | 'audioOutput'
  | 'outputSelection'
  | 'gamepad'
  | 'battery'
  | 'motionSensors'
  | 'genericSensors'
  | 'touch'
  | 'fullscreen'
  | 'vibration'
  | 'wakeLock'
  | 'webgl'
  | 'webgl2'
  | 'workers'
export type CapabilityState =
  'available' | 'needs-permission' | 'denied' | 'unsupported' | 'insecure-context' | 'not-detected'
export interface TestResult {
  id: string
  status: TestStatus
  startedAt?: number
  finishedAt?: number
  durationMs: number
  details: Record<string, string | number | boolean>
  note?: string
  activeMs?: number
  visits?: number
  metrics?: Metric[]
  suggestion?: Suggestion
}
export interface TestModule {
  id: string
  order: number
  icon: Component
  titleKey: string
  descriptionKey: string
  component: () => Promise<Component | { default: Component }>
  isSupported?: () => boolean
  capability?: CapabilityId
  category?: 'input' | 'av' | 'display' | 'system' | 'performance'
  estimatedSeconds?: number
}
```

### Registry (`src/core/registry.ts`)

```ts
export interface ModuleEntryRecord {
  path: string
  module: { default: TestModule }
}
export function validateModuleEntries(entries: ModuleEntryRecord[]): TestModule[]
export function getTestModules(): TestModule[]
export function getTestModule(id: string): TestModule | undefined
```

Discovers modules with `import.meta.glob('../tests/*/index.ts', { eager: true })`. Each module's
`index.ts` default-exports a `TestModule`. Adding a module requires no shared-file edits.

Validation: duplicate `id` or an `id` that does not match its directory name throws.

### Module order (`src/core/order.ts`)

`CATEGORY_ORDER` is the ONE module sequence: `input → av → display → system → performance`, each
group keeping the module's own `order`. `getTestModules()` returns `orderedModules(...)` of that,
and the rail groups, the overview grid, the header's prev/next buttons and the "Test N of N" counter
all read it, so the four cannot disagree. A module with no `category` belongs to `system`.

### Locales

Per module `src/tests/<id>/locales/{en,es}.json`, merged under `tests.<id>` by `src/i18n/` via
`import.meta.glob`. Shell strings live in `src/i18n/locales/{en,es}.json`.

Convention keys:

- `tests.<id>.title`
- `tests.<id>.description`

### Routes

`/` overview grid, `/test/:id` one test, `/report` results, `/kit` design-system gallery; `/summary`
redirects to `/report`. Unknown id renders 404. Prev/next and the "Test N of N" counter follow the
single order in `src/core/order.ts`.

### Results store (`src/core/results.ts`)

```ts
export function enter(id: string): void
export function leave(id: string): void
export function leaveAll(): void
export function attachVisibilityTracking(): () => void
export function activeTime(id: string): number
export function start(id: string): void
export function pass(
  id: string,
  details?: Record<string, string | number | boolean>,
  opts?: { metrics?: Metric[] },
): void
export function fail(
  id: string,
  details?: Record<string, string | number | boolean>,
  note?: string,
  opts?: { metrics?: Metric[] },
): void
export function skip(
  id: string,
  details?: Record<string, string | number | boolean>,
  opts?: { metrics?: Metric[] },
): void
export function reset(): void
export function elapsed(id: string): number
export function getResult(id: string): TestResult | undefined
export function getAllResults(): Record<string, TestResult>
export function getStatus(id: string): TestStatus
export function setMetrics(id: string, metrics: Metric[]): void
export function upsertMetric(id: string, metric: Metric): void
export function suggest(id: string, suggestion: Suggestion | null): void
export function concludedCount(): number
export function progress(moduleIds: string[]): { done: number; total: number; ratio: number }
export function useResults(): { readonly value: Record<string, TestResult> }
```

Semantics: `enter` opens a module's page — it accrues active time and increments visits but does NOT
change the status (opening alone must not mark a test "In progress"; it stays "Not started" on home
and in the rail). `markStarted` is the interaction signal: the first call moves a pending test to
'running'. `setLive(id, bool)` is the module-activity signal and also marks the test started;
`isLive(id)` is what the stage/Readings header reads to show "Live" vs a neutral "Idle". `leave`
accrues (now-activeSince) into activeMs, clears activeSince, and clears currentId unless called via
leaveAll. `leaveAll` leaves all active tests while preserving currentId for resume.
`attachVisibilityTracking` installs a visibilitychange listener (hidden → leaveAll, visible → resume
currentId without incrementing visits) and returns cleanup; not called at import. `resume` is
private. `start` resets to pending, enters and marks started. `pass/fail/skip` conclude with
durationMs=activeTime. `setMetrics` replaces; `upsertMetric` merges by key; `suggest(null)` clears.
`elapsed`/`activeTime` include the live span. `concludedCount` counts passed+failed+skipped.
`progress` returns done/total/ratio among given ids. Persistence: sessionStorage key
`pc-test-online:results`.

### Score (`src/core/score.ts`)

```ts
export interface HealthScore {
  score: number | null
  grade: 'A' | 'B' | 'C' | 'D' | 'F' | null
  passed: number
  failed: number
  skipped: number
  untested: number
  total: number
}
export function computeScore(results: Record<string, TestResult>, moduleIds: string[]): HealthScore
```

Formula: denominator = passed + failed; score = round(100 * passed / denominator) when
denominator >= 1, else null; grade is null when score is null, otherwise A>=90, B>=75, C>=60, D>=40,
else F. skipped is its own count; pending and running count as untested. skipped, pending and
running are excluded from the denominator.

### Environment (`src/core/environment.ts`)

```ts
export interface EnvironmentInfo {
  browser: { name: string; version: string }
  os: { name: string; version: string }
  platform: string
  mobile: boolean
  secureContext: boolean
  cores: number | null
  memoryGb: number | null
  screen: { width: number; height: number; dpr: number; colorDepth: number }
  touchPoints: number
  languages: string[]
  timeZone: string
}
export async function getEnvironment(): Promise<EnvironmentInfo>
export async function detectCapability(id: CapabilityId): Promise<CapabilityState>
export async function detectCapabilities(
  ids?: CapabilityId[],
): Promise<Record<CapabilityId, CapabilityState>>
export function capabilityMessageKey(state: CapabilityState): string
export function isUsable(state: CapabilityState): boolean
```

CapabilityState meanings: 'available' = ready; 'needs-permission' = API present but permission not
yet granted; 'denied' = permission blocked; 'unsupported' = API absent; 'insecure-context' =
requires secure context (e.g. camera on http://); 'not-detected' = API present but no device found
(e.g. no gamepad connected). `isUsable` returns true for 'available', 'needs-permission', and
'not-detected'. `capabilityMessageKey` returns `capability.state.<state>`.

### Report (`src/core/report.ts`)

```ts
export interface Report {
  appVersion: string
  timestamp: string
  userAgent: string
  results: TestResult[]
}
export interface ReportV2 {
  schema: 2
  appVersion: string
  createdAt: string
  environment: EnvironmentInfo | null
  score: HealthScore
  results: Array<TestResult & { titleKey: string }>
}
export function buildReport(): Report
export async function buildReportV2(): Promise<ReportV2>
export async function exportJson(filename?: string): Promise<void>
```

### Share (`src/core/share.ts`)

```ts
export async function encodeShare(report: ReportV2): Promise<string>
export async function decodeShare(payload: string): Promise<ReportV2 | null>
export function shareUrl(payload: string, origin?: string): string
```

Encoding: gzip via CompressionStream then base64url; falls back to `u.` + base64url when streams are
unavailable. Compact payload shape:
`{ schema, appVersion, createdAt, environment, score, results: [{ id, s: 'p'|'r'|'P'|'F'|'S', a: activeMs rounded to 100 ms, m: [key, value, unit?, tone?] }] }`.
Restored metrics get labelKey `tests.<id>.metrics.<key>` and titleKey `tests.<id>.title`. Stripped
fields: result notes and environment.languages. `shareUrl` returns `${origin}/report#r=${payload}`.
`decodeShare` returns null on any validation failure.

### HTML report (`src/core/htmlReport.ts`)

```ts
export function escapeHtml(value: unknown): string
export function collectCss(doc: Document): string
export function inlineFonts(
  css: string,
  fetcher: (url: string) => Promise<string | null>,
): Promise<string>
export function snapshotReport(root: HTMLElement, doc: Document, opts: SnapshotOptions): string
export function downloadHtmlReport(
  root: HTMLElement,
  doc: Document,
  opts: Omit<SnapshotOptions, 'fontCss'>,
): Promise<void>
```

The export is a snapshot of the live report page: `ReportPage` passes its root element, the clone
keeps the `data-v-*` attributes so the scoped styles apply, every same-origin stylesheet is inlined,
the `@font-face` files become data URLs, canvases become `<img>` with a png data URL, and
`[data-export="omit"]` subtrees plus scripts, inputs, buttons and `on*` attributes are stripped. The
current `data-theme` and `color-scheme` are carried over. Self-contained document, no scripts, no
external http references.

### History (`src/core/history.ts`)

```ts
export interface HistoryEntry {
  id: string
  savedAt: string
  score: HealthScore
  environment: Pick<EnvironmentInfo, 'browser' | 'os'> | null
  results: Array<Pick<TestResult, 'id' | 'status' | 'activeMs' | 'metrics'>>
}
export function saveToHistory(report: ReportV2): HistoryEntry
export function listHistory(): HistoryEntry[]
export function removeFromHistory(id: string): void
export function clearHistory(): void
export function compareWithPrevious(
  current: ReportV2,
): Array<{ id: string; key: string; previous: MetricValue; current: MetricValue }>
```

Semantics: localStorage key `pc-test-online:history`, max 10 entries newest-first.
`compareWithPrevious` returns metric deltas vs the most recent saved entry. `Metric`/`MetricValue`
come from `src/core/types.ts`.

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
- `metrics?: Metric[]` rendered in the aside summary.
- `help` slot: rendered inside the standard `KitCallout` (tone `neutral`) in the aside, so every
  module's note gets the same treatment.

**Metrics ownership (single writer).** `TestLayout` is the ONLY writer of a module's metrics in the
results store: it watches the `metrics` prop (`deep: true, immediate: true`) and calls
`setMetrics(testId, metrics)`. A module hands its readings up through that prop and must NOT call
`setMetrics` itself — two writers race and the last one wins. (`suggest` stays with the module.)

Action buttons: Pass, Fail, Skip, Retest. Fail reveals a note textarea; confirming calls
`fail(id, details, note)`.

**Unavailable modules (one pattern).** When `stateOf(module)` is not usable the shell renders the
module-unavailable block: a neutral `Unavailable` pill (`capability.unavailable`,
`KitBadge tone="neutral"`), the module's own reason text in the empty state
(`capability.state.<state>` + `capability.help.<state>`) and a primary Skip. The rail's sub-label
uses the same short `Unavailable` wording and a neutral colour, never a red/amber pill. Modules
never render their own red error state for this case.

**Live vs idle.** The stage and Readings headers show `Live` (green dot) only while `isLive(testId)`
is true — i.e. the module called `setLive(id, true)` — and a neutral `Idle` otherwise. A module that
streams data opts in with a one-line `setLive(id, true)` / `setLive(id, false)`; the default is
`Idle`.

### Guided advance timer

`TestLayout` keeps the guided-advance `setTimeout(…, 700)` in `advanceTimer` and cancels it on
unmount (`onBeforeUnmount`), on manual navigation (a watcher on `router.currentRoute`) and before
re-arming it, so a pending advance can never fire after the tester has already moved on.

### Lib (`src/lib/`)

`media.ts`: `getUserMedia` wrapper mapping to `MediaErrorKind`; `useDevices(kind)`;
`useMediaStream()` (stops all tracks on stop and unmount). `audio.ts`: shared `AudioContext` resumed
on user gesture.

## Module author guide

### Minimal module

`src/tests/example/index.ts`:

```ts
import type { TestModule } from '@/core/types'
import { FlaskConical } from 'lucide-vue-next'

const mod: TestModule = {
  id: 'example',
  order: 50,
  icon: FlaskConical,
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

- `useMediaStream()` / `useDevices(kind)` / `getAudioContext()` / `resumeAudioContext()` /
  `PermissionPrompt`.

## E2E conventions

- Playwright: Chromium with `--use-fake-device-for-media-stream` and
  `--use-fake-ui-for-media-stream`.
- webServer: `npm run build && npm run preview` on port 4173.
- Shell guarantees `data-testid`s: `pass-button`, `fail-button`, `skip-button`, `retest-button`,
  `fail-confirm-button`, and `status-light-<id>` (with `data-status`) from `TestRail`.
- Reach a module at `/test/<id>`.
- Set `E2E_PORT` env var to run on a non-default port (default 4173).
- reuseExistingServer is false: parallel workers must not share a preview server.

## Theme tokens (only allowed colours)

Dark (`:root, [data-theme='dark']`) and light (`[data-theme='light']`) each define the complete
semantic token set. Modules should use the `--color-*` names; the short aliases (`--bg`, `--text`,
`--surface`, `--border`, `--text-secondary`, `--color-text-muted`, `--color-warning-bg`) still exist
in `tokens.css` for not-yet-migrated modules and map onto them.

- `--color-bg`
- `--color-text`
- `--color-text-2`
- `--color-border`
- `--color-surface-1`
- `--color-danger`
- `--color-warning`
- `--color-warning-soft`
- `--color-success`
- `--color-accent`
- `--color-text-3`

## Bundle and PWA

### Code splitting

Non-overview routes (`/test/:id`, `/report`, `/kit`, 404) are lazy-loaded via dynamic `import()` in
`src/router.ts`. The overview keeps its module metadata eager through the registry, so rendering the
grid needs no module component code. `main.ts` also lazy-loads `App.vue` and the i18n bundle so the
entry chunk stays within budget. Vendor chunks (`vendor-vue`) are split in `vite.config.ts`.

### Service worker cache strategy and update behaviour

`public/sw.js` is hand-written and registered in `src/main.ts` only in production builds.

- Precache: the app shell list is injected at build time by the `precache-manifest` Vite plugin.
- Hashed assets: cache-first from the runtime cache, populated on miss.
- Navigations: network-first, caching only `ok` responses; offline falls back to the cached
  navigation or `/index.html`.
- Cross-origin requests and media streams (video/audio destinations, `Range` requests, blob/
  mediastream URLs) are never cached.
- Cache names include a build hash derived from the sorted precache list, so a new build creates new
  caches and `activate` deletes the previous build's caches.
- The worker does **not** call `skipWaiting()`. A new worker waits for existing tabs to close before
  activating, avoiding broken lazy chunks after a deploy. `clients.claim()` runs on activate (safe
  for the first install). `src/router.ts` registers `router.onError` to detect a failed dynamic
  import and reload once via `window.location.assign`, guarded by `sessionStorage` against loops.

### Precache plugin

`vite.config.ts` defines a small `precache-manifest` plugin (`apply: 'build'`) that walks `dist`,
excludes `sw.js`, source maps and the `.vite/` directory, sorts the remaining files, computes a
short SHA-256 of the list, rewrites `public/sw.js`'s `__PRECACHE_MANIFEST__` placeholder with the
JSON file list and `__BUILD_VERSION__` placeholders with the hash.

### Size budget

`scripts/size-check.mjs` (npm script `size-check`) reads `dist/.vite/manifest.json` to find the
`isEntry` chunk(s) and fails if any entry chunk exceeds 18720 bytes gzip, or any file under
`dist/assets` exceeds 150 kB gzip. CI runs it after the build step.

## Testing helpers

Use `src/test-utils/mount.ts` `mountWithPlugins` to mount components with i18n and router.

## Unsupported modules

An unsupported module is shown greyed with a generic `t('buttons.unsupported')` message and a
one-click Skip. It is never hidden silently.
