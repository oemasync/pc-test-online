<template>
  <TestLayout
    test-id="benchmark"
    :title="t('tests.benchmark.title')"
    :details="details"
    :can-pass="canPass"
    :metrics="metrics"
  >
    <template #instructions>
      {{ t('tests.benchmark.instructions', { seconds: modeSeconds }) }}
    </template>

    <!-- ============================ VISUAL ============================ -->
    <template #visual>
      <div class="bench">
        <!-- ---------- pre-run hero ---------- -->
        <div
          v-if="!hasResult"
          class="bench__hero"
        >
          <div class="bench__hero-copy">
            <span class="bench__eyebrow">{{ t('tests.benchmark.ready') }}</span>
            <p class="bench__hero-sub">
              {{ t('tests.benchmark.heroLine') }}
            </p>

            <KitSegmented
              v-model="mode"
              :options="modeOptions"
              :label="t('tests.benchmark.modeLabel')"
              :disabled="running"
            />

            <div class="bench__hero-actions">
              <KitButton
                variant="primary"
                size="lg"
                data-testid="run-button"
                :loading="running"
                @click="run"
              >
                <template #leading>
                  <Play :size="16" />
                </template>
                {{ t('tests.benchmark.run') }}
              </KitButton>
              <span class="bench__duration">
                <Timer :size="14" />
                {{ formatClock(modeSeconds) }}
              </span>
            </div>

            <KitCallout
              tone="info"
              class="bench__tip"
            >
              <template #default>
                <span class="bench__tip-text">{{ t('tests.benchmark.tip') }}</span>
              </template>
            </KitCallout>
          </div>

          <div
            class="bench__hero-visual"
            aria-hidden="true"
          >
            <div class="bench__dial">
              <div class="bench__dial-ring" />
              <div class="bench__dial-ring bench__dial-ring--inner" />
              <div class="bench__dial-ticks" />
              <div class="bench__dial-core">
                <Cpu :size="26" />
              </div>
            </div>
            <ul class="bench__hero-legend">
              <li><span class="bench__legend-dot bench__legend-dot--1" />{{ t('tests.benchmark.phaseCpuSingle') }}</li>
              <li><span class="bench__legend-dot bench__legend-dot--2" />{{ t('tests.benchmark.phaseCpuMulti') }}</li>
              <li><span class="bench__legend-dot bench__legend-dot--3" />{{ t('tests.benchmark.phaseMemory') }}</li>
              <li><span class="bench__legend-dot bench__legend-dot--4" />{{ t('tests.benchmark.phaseGpu') }}</li>
            </ul>
          </div>
        </div>

        <!-- ---------- running / finished cluster ---------- -->
        <div
          v-else
          class="bench__cluster"
        >
          <div
            ref="gaugeGrid"
            class="bench__gauges"
            data-testid="bench-gauges"
          >
            <div
              v-for="g in gauges"
              :key="g.key"
              class="bench__gauge"
              :class="{
                'bench__gauge--active': g.state === 'running',
                'bench__gauge--done': g.state === 'done',
              }"
            >
              <div class="bench__gauge-ring">
                <!-- KitGauge keeps its aria-label on the <svg role="meter">, so the
                     visible centre is replaced (not removed) here: the ring shows
                     only the sub-score number. -->
                <KitGauge
                  class="bench__gauge-kit"
                  :value="g.value"
                  :label="g.ariaLabel"
                  :size="gaugeSize"
                  :tone="g.tone"
                  :decimals="0"
                />
                <span class="bench__gauge-ring-text">{{ g.ringText }}</span>
              </div>
              <div class="bench__gauge-foot">
                <span class="bench__gauge-label">{{ g.label }}</span>
                <span class="bench__gauge-value">
                  {{ g.display }}<span
                    v-if="g.unit"
                    class="bench__gauge-unit"
                  >{{ ' ' }}{{ g.unit }}</span>
                </span>
                <!-- Below the label, never over the arc. -->
                <span
                  v-if="g.state === 'running'"
                  class="bench__gauge-live"
                >{{ t('tests.benchmark.statusRunning') }}</span>
              </div>
            </div>
          </div>

          <div class="bench__side">
            <div class="bench__progress">
              <div class="bench__progress-head">
                <span class="bench__progress-label">{{ t('tests.benchmark.progressLabel') }}</span>
                <span class="bench__progress-pct">{{ progressPct }}%</span>
              </div>
              <div
                class="bench__bar"
                role="progressbar"
                :aria-valuenow="progressPct"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-label="t('tests.benchmark.progressLabel')"
              >
                <span
                  class="bench__bar-fill"
                  :style="{ width: `${progressPct}%` }"
                />
              </div>
              <div class="bench__clocks">
                <span class="bench__clock">
                  <span class="bench__clock-label">{{ t('tests.benchmark.elapsed') }}</span>
                  <span class="bench__clock-value">{{ formatClock(elapsedSeconds) }}</span>
                </span>
                <span class="bench__clock">
                  <span class="bench__clock-label">{{ t('tests.benchmark.remaining') }}</span>
                  <span class="bench__clock-value">{{ running ? formatClock(remainingSeconds) : '—' }}</span>
                </span>
              </div>
            </div>

            <ol class="bench__phases">
              <li
                v-for="p in phases"
                :key="p.key"
                class="bench__phase"
                :class="`bench__phase--${p.state}`"
              >
                <span class="bench__phase-icon">
                  <KitRing
                    v-if="p.state === 'running'"
                    :progress="p.progress"
                    :size="22"
                    :stroke="3"
                    :label="p.ariaLabel"
                  />
                  <Loader2
                    v-else-if="p.state === 'waiting'"
                    :size="14"
                  />
                  <Check
                    v-else-if="p.state === 'done'"
                    :size="14"
                  />
                  <Minus
                    v-else-if="p.state === 'skipped'"
                    :size="14"
                  />
                  <span
                    v-else
                    class="bench__phase-dot"
                  />
                </span>
                <span class="bench__phase-name">{{ p.label }}</span>
                <span
                  v-if="p.state === 'done'"
                  class="bench__phase-score"
                >{{ p.score ?? '—' }}</span>
                <span
                  v-else-if="p.state === 'skipped'"
                  class="bench__phase-score bench__phase-score--muted"
                >{{ t('tests.benchmark.statusSkipped') }}</span>
                <span
                  v-else-if="p.state === 'running'"
                  class="bench__phase-state"
                >{{ t('tests.benchmark.statusRunning') }} {{ Math.round(p.progress * 100) }}%</span>
                <span
                  v-else
                  class="bench__phase-state bench__phase-state--muted"
                >{{ t('tests.benchmark.statusQueued') }}</span>
              </li>
            </ol>

            <div class="bench__actions">
              <KitButton
                v-if="running"
                variant="danger"
                size="md"
                data-testid="abort-button"
                @click="abort"
              >
                <template #leading>
                  <Square :size="14" />
                </template>
                {{ t('tests.benchmark.abort') }}
              </KitButton>
              <KitButton
                v-else
                variant="secondary"
                size="md"
                data-testid="run-button"
                @click="run"
              >
                <template #leading>
                  <RotateCcw :size="15" />
                </template>
                {{ t('tests.benchmark.rerun') }}
              </KitButton>
            </div>
          </div>
        </div>

        <!-- ---------- results ---------- -->
        <div
          v-if="result"
          class="bench__results"
        >
          <div class="bench__overall">
            <div class="bench__overall-main">
              <KitGauge
                :value="overall ?? 0"
                :label="t('tests.benchmark.overallLabel')"
                :size="184"
                :tone="overallTone"
              />
              <div class="bench__overall-side">
                <KitBadge
                  :tone="tierTone"
                  size="md"
                  uppercase
                >
                  {{ tierLabel }}
                </KitBadge>
              </div>
            </div>
            <!-- A block below the ring row, never a flex sibling of the ring: as
                 one it started inside the ring's box and the arc struck through. -->
            <p class="bench__overall-caption">
              {{ overallCaption }}
            </p>
          </div>

          <div class="bench__subs">
            <article
              v-for="s in subScores"
              :key="s.key"
              class="bench__sub"
            >
              <header class="bench__sub-head">
                <span class="bench__sub-label">{{ s.label }}</span>
                <span class="bench__sub-spread">{{ s.spread }}</span>
              </header>
              <!-- One title line (label + ±%) above; the value line carries no
                   second copy of the label. -->
              <p
                class="bench__sub-value"
                :class="`bench__sub-value--${s.tone}`"
              >
                <span class="bench__sub-number">{{ s.value }}</span>
                <span
                  v-if="s.unit"
                  class="bench__sub-unit"
                >{{ ' ' }}{{ s.unit }}</span>
              </p>
              <div
                class="bench__ref"
                :aria-label="s.refAria"
              >
                <span
                  class="bench__ref-marker bench__ref-marker--laptop"
                  :style="{ left: `${s.laptopPct}%` }"
                />
                <span
                  class="bench__ref-marker bench__ref-marker--desktop"
                  :style="{ left: `${s.desktopPct}%` }"
                />
                <span
                  class="bench__ref-fill"
                  :style="{ width: `${s.fillPct}%` }"
                />
              </div>
              <p class="bench__ref-legend">
                <span>{{ t('tests.benchmark.refLabel') }}</span>
                <span class="bench__ref-key">
                  <i class="bench__ref-swatch bench__ref-swatch--laptop" />{{ t('tests.benchmark.refLaptop') }}
                  <i class="bench__ref-swatch bench__ref-swatch--desktop" />{{ t('tests.benchmark.refDesktop') }}
                </span>
              </p>
            </article>
          </div>

          <KitCallout
            v-if="gpuUnavailable"
            tone="neutral"
            class="bench__gpu-note"
          >
            {{ t('tests.benchmark.gpuUnavailableHint') }}
          </KitCallout>

          <KitCallout
            v-if="result && !result.allChecksumsVerified"
            tone="danger"
            :title="t('tests.benchmark.checksumTitle')"
            assertive
          >
            {{ t('tests.benchmark.checksumBody') }}
          </KitCallout>

          <KitCallout
            v-if="error"
            tone="danger"
            :title="t('tests.benchmark.errorTitle')"
            assertive
          >
            {{ t('tests.benchmark.errorBody') }}
          </KitCallout>
        </div>

        <!-- history -->
        <section class="bench__history">
          <header class="bench__history-head">
            <h3 class="bench__history-title">
              {{ t('tests.benchmark.historyTitle') }}
            </h3>
            <span class="bench__count">{{ t('tests.benchmark.historyCount', { count: history.length }) }}</span>
          </header>

          <KitEmptyState
            v-if="history.length === 0"
            :icon="Gauge"
            :title="t('tests.benchmark.historyEmptyTitle')"
            :body="t('tests.benchmark.historyEmpty')"
          />

          <div
            v-else
            class="bench__table-wrap"
          >
            <!-- One sparkline for the whole history, not one per row: a copy in
                 every TREND cell repeated the same picture down the column. -->
            <div class="bench__trend">
              <span class="bench__trend-title">
                {{ t('tests.benchmark.trendTitle', { count: trendValues.length }) }}
              </span>
              <KitSparkline
                :values="trendValues"
                :width="220"
                :height="28"
                tone="accent"
                :label="t('tests.benchmark.sparkLabel')"
              />
            </div>

            <table class="bench__table">
              <thead>
                <tr>
                  <th scope="col">
                    {{ t('tests.benchmark.historyDate') }}
                  </th>
                  <th scope="col">
                    {{ t('tests.benchmark.historyMode') }}
                  </th>
                  <th scope="col">
                    {{ t('tests.benchmark.historyScore') }}
                  </th>
                  <th scope="col">
                    {{ t('tests.benchmark.historyChange') }}
                  </th>
                  <th scope="col">
                    {{ t('tests.benchmark.compareColumn') }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(h, i) in history"
                  :key="`${h.at}-${i}`"
                  :class="{ 'bench__row--current': i === 0 }"
                >
                  <td class="bench__date">
                    {{ formatDate(h.at) }}
                  </td>
                  <td>
                    <span class="bench__mode">{{ modeLabel(h.mode) }}</span>
                  </td>
                  <td class="bench__score">
                    {{ formatInt(h.overall) }}
                  </td>
                  <!-- Each run's change against the run before it. The oldest
                       row has nothing before it, so it shows a dash. -->
                  <td class="bench__change">
                    <span
                      v-if="overallDelta(i) === null"
                      class="bench__delta bench__delta--muted"
                    >—</span>
                    <span
                      v-else
                      class="bench__delta"
                      :class="deltaTone(overallDelta(i))"
                    >{{ deltaLabel(overallDelta(i)) }}</span>
                  </td>
                  <td class="bench__compare-cell">
                    <KitButton
                      v-if="i < history.length - 1"
                      variant="ghost"
                      size="sm"
                      :aria-label="t('tests.benchmark.compareRun', { date: formatDate(h.at) })"
                      @click="compareIndex = i; compareOpen = true"
                    >
                      {{ t('tests.benchmark.compareLabel') }}
                    </KitButton>
                    <!-- The oldest run has nothing before it to compare with. -->
                    <span
                      v-else
                      class="bench__delta bench__delta--muted"
                    >—</span>
                  </td>
                </tr>
              </tbody>
            </table>

            <!-- Only once a previous run is actually chosen: comparing the
                 newest run with itself would show a panel of zeros. -->
            <div
              v-if="compareOpen && delta"
              class="bench__compare"
            >
              <span class="bench__compare-title">{{ t('tests.benchmark.compareLabel') }}</span>
              <ul class="bench__compare-list">
                <li
                  v-for="c in compareRows"
                  :key="c.key"
                  class="bench__compare-item"
                >
                  <span class="bench__compare-name">{{ c.label }}</span>
                  <span
                    class="bench__compare-value"
                    :class="c.tone"
                  >
                    <TrendingUp
                      v-if="c.dir === 'up'"
                      :size="13"
                    />
                    <TrendingDown
                      v-else-if="c.dir === 'down'"
                      :size="13"
                    />
                    <Minus
                      v-else
                      :size="13"
                    />
                    {{ c.text }}
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <!-- Above 25% run-to-run variation the passes disagree enough that the
             score alone would read as a stable measurement. -->
        <KitCallout
          v-if="variesAcrossPasses(spread)"
          tone="warning"
          :title="t('tests.benchmark.variationTitle')"
        >
          {{ t('tests.benchmark.variationBody') }}
        </KitCallout>

        <KitCallout
          v-if="error && !hasResult"
          tone="danger"
          :title="t('tests.benchmark.errorTitle')"
          assertive
        >
          {{ t('tests.benchmark.errorBody') }}
          <!-- The underlying message (a failed child worker, a blocked
               constructor) is what makes the failure diagnosable. -->
          <span class="bench__error-detail">{{ error }}</span>
        </KitCallout>

        <p
          class="bench__sr"
          aria-live="polite"
          aria-atomic="true"
        >
          {{ liveMessage }}
        </p>
      </div>
    </template>

    <!-- ============================ CONTROLS ============================ -->
    <template #controls>
      <span class="bench__control-hint">{{ t('tests.benchmark.modeHint', { seconds: modeSeconds, runs: modeRuns }) }}</span>
      <span class="bench__control-spacer" />
      <span
        v-if="running"
        class="bench__control-hint"
      >{{ t('tests.benchmark.statusRunning') }}</span>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import TestLayout from '@/ui/TestLayout.vue';
import KitButton from '@/ui/kit/KitButton.vue';
import KitBadge from '@/ui/kit/KitBadge.vue';
import KitCallout from '@/ui/kit/KitCallout.vue';
import KitEmptyState from '@/ui/kit/KitEmptyState.vue';
import KitSegmented from '@/ui/kit/KitSegmented.vue';
import {
    Check,
    Cpu,
    Gauge,
    Loader2,
    Minus,
    Play,
    RotateCcw,
    Square,
    Timer,
    TrendingDown,
    TrendingUp,
} from 'lucide-vue-next';
import type { Metric, Tone } from '@/core/types';
import { suggest } from '@/core/results';
import type { BenchmarkPhase, BenchmarkResultData } from './worker';
import {
    compareWithPrevious,
    formatClock,
    formatDelta,
    formatInt,
    formatOne,
    HISTORY_KEY,
    isStable,
    variesAcrossPasses,
    MODE_RUNS,
    MODE_SECONDS,
    MODE_TARGET_MS,
    normaliseScore,
    overallScore,
    parseHistory,
    pushHistory,
    REFERENCE_POINTS,
    referencePercent,
    stabilityPercent,
    tierFor,
    toneForScore,
    type BenchHistoryEntry,
    type BenchMode,
    type BenchSubScores,
    type BenchTier,
} from './logic';

// The gauge cluster only carries information once a run has finished, so it is
// loaded on first render of the results instead of being evaluated with the
// route chunk. Everything else the page needs immediately stays static.
const KitGauge = defineAsyncComponent(() => import('@/ui/kit/KitGauge.vue'));
const KitRing = defineAsyncComponent(() => import('@/ui/kit/KitRing.vue'));
const KitSparkline = defineAsyncComponent(() => import('@/ui/kit/KitSparkline.vue'));

type PhaseState = 'waiting' | 'running' | 'done' | 'skipped';

interface GaugeView {
    key: keyof BenchSubScores;
    label: string;
    value: number;
    display: string;
    unit: string;
    tone: 'accent' | 'success' | 'warning' | 'danger';
    state: PhaseState;
    /** Text inside the ring: the sub-score number, or a dash before data. */
    ringText: string;
    ariaLabel: string;
}

const { t } = useI18n();

const mode = ref<BenchMode>('quick');
const running = ref(false);
const result = ref<BenchmarkResultData | null>(null);
const error = ref<string | null>(null);
const progress = ref(0);
const activePhase = ref<BenchmarkPhase | null>(null);
// Value a phase reports, in the scored unit: CPU in MOps/s, memory in GB/s,
// GPU in Gpx/s. Every display of a phase result (ring foot, phase list, Readings
// metric, result card) goes through phaseDisplay() so the strings cannot drift.
function phaseDisplay(key: BenchmarkPhase, raw: number): { value: string; unit: string } {
    if (key === 'memory') return { value: formatOne(raw / 1024), unit: t('tests.benchmark.unitMemory') };
    if (key === 'gpu') return { value: formatOne(raw / 1000), unit: t('tests.benchmark.unitGpu') };
    return { value: formatInt(raw), unit: t('tests.benchmark.unitCpu') };
}

/** The scored raw value for a phase: the run's median once finished, else the
 *  value the worker reported when that phase completed. */
function phaseRaw(key: BenchmarkPhase): number | null {
    const r = result.value;
    if (r) {
        if (key === 'cpuSingle') return r.singleThreadScore;
        if (key === 'cpuMulti') return r.multiThreadThroughput;
        if (key === 'memory') return r.memoryBandwidthMiBps;
        return r.gpuFillRateMPixelsPerSec;
    }
    const live = phaseDone.value[key];
    return typeof live === 'number' ? live : null;
}

const phaseProgress = ref(0);
// Per-phase measured value, filled as each phase reports `phase-done`.
const phaseDone = ref<Partial<Record<BenchmarkPhase, number>>>({});
const startedAt = ref(0);
const nowMs = ref(0);
const history = ref<BenchHistoryEntry[]>(readHistory());
const compareIndex = ref(0);
const compareOpen = ref(false);
const narrowViewport = ref(false);
const benchEpoch = ref(0);

let worker: Worker | null = null;
let clockTimer: number | null = null;

const modeOptions = computed(() => [
    { value: 'quick', label: t('tests.benchmark.modeQuick') },
    { value: 'standard', label: t('tests.benchmark.modeStandard') },
    { value: 'extended', label: t('tests.benchmark.modeExtended') },
]);

const modeSeconds = computed(() => MODE_SECONDS[mode.value]);
const modeRuns = computed(() => MODE_RUNS[mode.value]);

function readHistory(): BenchHistoryEntry[] {
    try {
        return parseHistory(localStorage.getItem(HISTORY_KEY));
    } catch {
        return [];
    }
}

function writeHistory(list: BenchHistoryEntry[]): void {
    try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
    } catch {
        /* storage unavailable or full: history is a convenience, not a requirement */
    }
}

/* ------------------------------ derived ------------------------------ */

const hasResult = computed(() => running.value || result.value !== null);

const normScores = computed<BenchSubScores>(() => {
    const r = result.value;
    const base: BenchSubScores = { cpuSingle: 0, cpuMulti: 0, memory: 0, gpu: null };
    if (!r) return base;
    const cpuSingle = normaliseScore(
        r.singleThreadScore,
        REFERENCE_POINTS.floor.cpuSingle,
        REFERENCE_POINTS.desktop.cpuSingle,
    );
    const cpuMulti = normaliseScore(
        r.multiThreadThroughput,
        REFERENCE_POINTS.floor.cpuMulti,
        REFERENCE_POINTS.desktop.cpuMulti,
    );
    // worker reports MiB/s; references and the UI are in GB/s
    const memory = normaliseScore(
        r.memoryBandwidthMiBps / 1024,
        REFERENCE_POINTS.floor.memory,
        REFERENCE_POINTS.desktop.memory,
    );
    const gpu =
        r.gpuFillRateMPixelsPerSec === null
            ? null
            : normaliseScore(
                  r.gpuFillRateMPixelsPerSec / 1000,
                  REFERENCE_POINTS.floor.gpu,
                  REFERENCE_POINTS.desktop.gpu,
              );
    return { cpuSingle, cpuMulti, memory, gpu };
});

const overall = computed<number | null>(() => overallScore(normScores.value));

const gpuUnavailable = computed(
    () => result.value !== null && result.value.gpuFillRateMPixelsPerSec === null,
);

const tier = computed<BenchTier | null>(() =>
    overall.value === null ? null : tierFor(overall.value),
);

const tierLabel = computed(() => {
    const tr = tier.value;
    if (!tr) return '—';
    return t(`tests.benchmark.tier${tr[0]!.toUpperCase()}${tr.slice(1)}`);
});

const tierTone = computed<'accent' | 'success' | 'warning' | 'danger'>(() => {
    const o = overall.value;
    if (o === null) return 'accent';
    return toneForScore(o);
});

const overallTone = computed<'accent' | 'success' | 'warning' | 'danger'>(() => tierTone.value);

const overallCaption = computed(() =>
    gpuUnavailable.value
        ? t('tests.benchmark.overallCaptionNoGpu')
        : t('tests.benchmark.overallCaption'),
);

const spread = computed(() =>
    result.value ? stabilityPercent(result.value.phaseSpread) : null,
);


const progressPct = computed(() => Math.round(Math.min(1, Math.max(0, progress.value)) * 100));

const elapsedSeconds = computed(() =>
    startedAt.value === 0 ? 0 : Math.max(0, (nowMs.value - startedAt.value) / 1000),
);

const remainingSeconds = computed(() =>
    Math.max(0, modeSeconds.value - elapsedSeconds.value),
);

/* ------------------------------ phases ------------------------------ */

const phaseDefs: { key: BenchmarkPhase; labelKey: string }[] = [
    { key: 'cpuSingle', labelKey: 'phaseCpuSingle' },
    { key: 'cpuMulti', labelKey: 'phaseCpuMulti' },
    { key: 'memory', labelKey: 'phaseMemory' },
    { key: 'gpu', labelKey: 'phaseGpu' },
];

function phaseState(key: BenchmarkPhase): PhaseState {
    const r = result.value;
    if (r) {
        if (key === 'gpu' && r.gpuFillRateMPixelsPerSec === null) return 'skipped';
        if (r.phaseMs[key] === null && key !== 'gpu') return 'skipped';
        return 'done';
    }
    if (!running.value || activePhase.value === null) return 'waiting';
    const idx = phaseDefs.findIndex(p => p.key === key);
    const activeIdx = phaseDefs.findIndex(p => p.key === activePhase.value);
    if (idx < activeIdx) return 'done';
    if (idx === activeIdx) return 'running';
    return 'waiting';
}

const phases = computed(() =>
    phaseDefs.map(p => {
        const state = phaseState(p.key);
        // The same scored value and the same formatter the ring uses, so the
        // number under the progress bar can never disagree with the ring.
        const raw = phaseRaw(p.key);
        let score: string | null = null;
        if (state === 'done' && raw !== null) {
            const shown = phaseDisplay(p.key, raw);
            score = `${shown.value} ${shown.unit}`;
        }
        return {
            key: p.key,
            label: t(`tests.benchmark.${p.labelKey}`),
            state,
            progress: state === 'running' ? phaseProgress.value : state === 'done' ? 1 : 0,
            score,
            ariaLabel: t(`tests.benchmark.${p.labelKey}`),
        };
    }),
);

// Gauge diameter. 132 on a desktop and 112 on a phone are the caps; the ring
// also shrinks to fit its grid column so four cards never overlap.
const GAUGE_MAX = 132;
const GAUGE_MAX_NARROW = 112;
const gaugeSize = computed(() => {
    const cap = narrowViewport.value ? GAUGE_MAX_NARROW : GAUGE_MAX;
    return Math.max(64, Math.min(cap, gaugeColumnWidth.value - 8));
});
const gaugeColumnWidth = ref(GAUGE_MAX);

/** The sub-score for a phase: the run's normalised score once it exists, else
 *  the score derived from the value that phase already reported. Without this a
 *  finished phase would read 0 until the whole run completed. */
function normFor(key: keyof BenchSubScores): number {
    const final = normScores.value[key];
    if (final !== null && final > 0) return final;
    const raw = phaseRaw(key);
    if (raw === null) return 0;
    const scaled = key === 'memory' ? raw / 1024 : key === 'gpu' ? raw / 1000 : raw;
    const ref = REFERENCE_POINTS;
    const floor = key === 'memory' ? ref.floor.memory : key === 'gpu' ? ref.floor.gpu : ref.floor[key];
    const desk = key === 'memory' ? ref.desktop.memory : key === 'gpu' ? ref.desktop.gpu : ref.desktop[key];
    return normaliseScore(scaled, floor, desk);
}

const gauges = computed<GaugeView[]>(() => {
    const defs: { key: keyof BenchSubScores; label: string }[] = [
        { key: 'cpuSingle', label: t('tests.benchmark.cpuSingleLabel') },
        { key: 'cpuMulti', label: t('tests.benchmark.cpuMultiLabel') },
        { key: 'memory', label: t('tests.benchmark.memoryLabel') },
        { key: 'gpu', label: t('tests.benchmark.gpuLabel') },
    ];
    return defs.map(d => {
        const state = phaseState(d.key);
        const raw = phaseRaw(d.key);
        const shown = raw === null ? null : phaseDisplay(d.key, raw);
        const value =
            state === 'done' || state === 'skipped' ? normFor(d.key) : liveGaugeValue(d.key);
        const noData = shown === null;
        return {
            key: d.key,
            label: d.label,
            value,
            // Below the ring: the raw measurement and its unit, always.
            display: shown ? shown.value : '—',
            unit: shown ? shown.unit : '',
            // Inside the ring: the sub-score, or a dash until there is one.
            ringText: noData || !(value > 0) ? '—' : `${Math.round(value)}`,
            tone: toneForScore(value),
            state,
            ariaLabel: `${d.label}: ${shown ? `${shown.value} ${shown.unit}` : t('tests.benchmark.statusQueued')}`,
        };
    });
});

/** While a phase is in flight the gauge sweeps toward a provisional value. */
function liveGaugeValue(key: keyof BenchSubScores): number {
    if (activePhase.value !== key || !running.value) return 0;
    const target = key === 'gpu' ? 62 : 58;
    return Math.max(0, Math.min(100, target * phaseProgress.value));
}

/* ----------------------------- sub-score rows ----------------------------- */

interface SubRow {
    key: keyof BenchSubScores;
    label: string;
    value: string;
    unit: string;
    tone: 'default' | 'success' | 'accent' | 'warning' | 'danger';
    spread: string;
    fillPct: number;
    laptopPct: number;
    desktopPct: number;
    refAria: string;
    legendValue: string;
}

const SUB_META: Record<keyof BenchSubScores, { labelKey: string; unitKey: string }> = {
    cpuSingle: { labelKey: 'cpuSingleLabel', unitKey: 'unitCpu' },
    cpuMulti: { labelKey: 'cpuMultiLabel', unitKey: 'unitCpu' },
    memory: { labelKey: 'memoryLabel', unitKey: 'unitMemory' },
    gpu: { labelKey: 'gpuLabel', unitKey: 'unitGpu' },
};

const subScoreRows = computed<SubRow[]>(() => {
    const r = result.value;
    if (!r) return [];
    const rows: SubRow[] = [];
    for (const key of ['cpuSingle', 'cpuMulti', 'memory', 'gpu'] as (keyof BenchSubScores)[]) {
        const meta = SUB_META[key]!;
        const norm = normScores.value[key];
        if (key === 'gpu' && norm === null) {
            rows.push({
                key,
                label: t(`tests.benchmark.${meta.labelKey}`),
                value: t('tests.benchmark.gpuUnavailable'),
                unit: '',
                tone: 'default',
                spread: '',
                fillPct: 0,
                laptopPct: 0,
                desktopPct: 100,
                refAria: t('tests.benchmark.gpuUnavailableHint'),
                legendValue: '—',
            });
            continue;
        }
        const raw =
            key === 'cpuSingle'
                ? r.singleThreadScore
                : key === 'cpuMulti'
                  ? r.multiThreadThroughput
                  : key === 'memory'
                    ? r.memoryBandwidthMiBps
                    : (r.gpuFillRateMPixelsPerSec ?? 0);
        // Same formatter as the ring foot, the phase list and Readings.
        const shown = phaseDisplay(key, raw);
        const unit = shown.unit;
        const value = shown.value;
        const spreadPct = r.phaseSpread[key];
        const tone: SubRow['tone'] = norm === null ? 'default' : toneForScore(norm);
        const laptopPct = refPercent(key, 'laptop');
        const desktopPct = refPercent(key, 'desktop');
        rows.push({
            key,
            label: t(`tests.benchmark.${meta.labelKey}`),
            value,
            unit,
            tone,
            spread:
                spreadPct === null
                    ? ''
                    : t('tests.benchmark.stabilityValue', { value: formatOne(spreadPct) }),
            fillPct: Math.max(2, Math.min(100, norm ?? 0)),
            laptopPct,
            desktopPct,
            refAria: `${t('tests.benchmark.refLabel')}: ${t('tests.benchmark.refLaptop')}, ${t('tests.benchmark.refDesktop')}`,
            legendValue: `${value} ${unit}`.trim(),
        });
    }
    return rows;
});

const subScores = computed<SubRow[]>(() => subScoreRows.value);

/** Position of a reference point on the 0..100 normalised bar. */
const refPercent = referencePercent;

/* ------------------------------ history ------------------------------ */

const trendValues = computed(() =>
    history.value
        .slice(0, 5)
        .map(h => h.overall)
        .reverse(),
);

const delta = computed(() => {
    // The chosen run against the run before it, so the panel matches the
    // button's label ("compare the 01:38 PM run with the previous run").
    const cur = history.value[compareIndex.value];
    const prev = history.value[compareIndex.value + 1];
    if (!cur) return null;
    return compareWithPrevious(cur, prev);
});

const compareRows = computed(() => {
    const d = delta.value;
    if (!d) return [];
    const rows: { key: string; label: string; text: string; tone: string; dir: 'up' | 'down' | 'flat' }[] = [];
    const push = (key: string, label: string, v: number | null, digits: number) => {
        if (v === null) {
            rows.push({ key, label, text: '—', tone: 'bench__delta--muted', dir: 'flat' });
            return;
        }
        rows.push({
            key,
            label,
            text: formatDelta(v, digits),
            tone: v > 0 ? 'bench__delta--up' : v < 0 ? 'bench__delta--down' : 'bench__delta--muted',
            dir: v > 0 ? 'up' : v < 0 ? 'down' : 'flat',
        });
    };
    push('overall', t('tests.benchmark.compareOverall'), d.overall, 1);
    push('cpuSingle', t('tests.benchmark.cpuSingleLabel'), d.cpuSingle, 0);
    push('cpuMulti', t('tests.benchmark.cpuMultiLabel'), d.cpuMulti, 0);
    push('memory', t('tests.benchmark.memoryLabel'), d.memory, 1);
    push('gpu', t('tests.benchmark.gpuLabel'), d.gpu, 1);
    return rows;
});

// Each row carries its change against the run before it, so the newest row
// shows how much the machine moved since the previous benchmark. The oldest
// row has nothing before it and shows no delta.
function overallDelta(index: number): number | null {
    const cur = history.value[index];
    const prev = history.value[index + 1];
    if (!cur || !prev) return null;
    return cur.overall - prev.overall;
}

function deltaLabel(v: number | null): string {
    if (v === null) return '';
    return formatDelta(v, 1);
}

/** Tone for a change value: up is success, down is danger, flat is muted. */
function deltaTone(v: number | null): string {
    if (v === null) return 'bench__delta--muted';
    return v > 0 ? 'bench__delta--up' : v < 0 ? 'bench__delta--down' : 'bench__delta--muted';
}

function modeLabel(m: BenchMode): string {
    if (m === 'quick') return t('tests.benchmark.modeQuick');
    if (m === 'standard') return t('tests.benchmark.modeStandard');
    return t('tests.benchmark.modeExtended');
}

function formatDate(at: number): string {
    try {
        return new Intl.DateTimeFormat(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        }).format(new Date(at));
    } catch {
        return '—';
    }
}

/* ------------------------------ metrics ------------------------------ */

const metrics = computed<Metric[]>(() => {
    const r = result.value;
    const list: Metric[] = [];
    if (!r) {
        list.push({
            key: 'mode',
            labelKey: 'tests.benchmark.metricsMode',
            value: modeLabel(mode.value),
        });
        return list;
    }
    list.push({
        key: 'overallScore',
        labelKey: 'tests.benchmark.metricsOverall',
        value: overall.value === null ? null : Math.round(overall.value),
        unit: '/100',
        tone: tierTone.value === 'accent' ? 'info' : tierTone.value,
    });
    list.push({
        key: 'tier',
        labelKey: 'tests.benchmark.metricsTier',
        value: tierLabel.value,
        // Same tone the tier badge uses, so the reading and the badge agree;
        // 'accent' is not a Metric tone, so it falls back to normal text.
        tone: tierTone.value === 'accent' ? undefined : tierTone.value,
    });
    const cpuSingle = phaseDisplay('cpuSingle', r.singleThreadScore);
    list.push({
        key: 'cpuSingle',
        labelKey: 'tests.benchmark.metricsCpuSingle',
        value: cpuSingle.value,
        unit: cpuSingle.unit,
        tone: toneForNorm(normScores.value.cpuSingle),
    });
    const cpuMulti = phaseDisplay('cpuMulti', r.multiThreadThroughput);
    list.push({
        key: 'cpuMulti',
        labelKey: 'tests.benchmark.metricsCpuMulti',
        value: cpuMulti.value,
        unit: cpuMulti.unit,
        tone: toneForNorm(normScores.value.cpuMulti),
    });
    const memory = phaseDisplay('memory', r.memoryBandwidthMiBps);
    list.push({
        key: 'memoryBandwidth',
        labelKey: 'tests.benchmark.metricsMemory',
        value: memory.value,
        unit: memory.unit,
        tone: toneForNorm(normScores.value.memory),
    });
    const gpu =
        r.gpuFillRateMPixelsPerSec === null ? null : phaseDisplay('gpu', r.gpuFillRateMPixelsPerSec);
    list.push({
        key: 'gpuFill',
        labelKey: 'tests.benchmark.metricsGpu',
        value: gpu ? gpu.value : null,
        // A null value never carries a unit: "—" with "Gpx/s" would read as a
        // measurement of zero.
        unit: gpu ? gpu.unit : undefined,
        tone: r.gpuFillRateMPixelsPerSec === null ? 'warning' : toneForNorm(normScores.value.gpu),
    });
    list.push({
        key: 'variation',
        labelKey: 'tests.benchmark.metricsVariation',
        value: spread.value === null ? null : `±${formatOne(spread.value)}%`,
        tone: spread.value === null ? 'neutral' : isStable(spread.value) ? 'success' : 'warning',
    });
    list.push({
        key: 'mode',
        labelKey: 'tests.benchmark.metricsMode',
        value: modeLabel(mode.value),
    });
    return list;
});

function toneForNorm(norm: number | null): Tone {
    if (norm === null) return 'warning';
    if (norm >= 55) return 'success';
    if (norm >= 30) return 'warning';
    return 'danger';
}

const details = computed<Record<string, string | number | boolean>>(() => {
    const r = result.value;
    if (!r) return {} as Record<string, string | number | boolean>;
    return {
        mode: mode.value,
        overallScore: overall.value === null ? 0 : Math.round(overall.value),
        tier: tier.value ?? 'none',
        cpuSingleThreadScore: r.singleThreadScore,
        cpuMultiThreadThroughput: r.multiThreadThroughput,
        scalingEfficiency: r.scalingEfficiency,
        memoryCopyBandwidthMiBps: r.memoryBandwidthMiBps,
        gpuFillRateMPixelsPerSec: r.gpuFillRateMPixelsPerSec ?? 0,
        stabilityPercent: spread.value ?? 0,
        intHashChecksum: r.singleChecksums.intHash,
        primeSieveChecksum: r.singleChecksums.primeSieve,
        matrixChecksum: r.singleChecksums.matrix,
        memoryChecksum: r.memoryChecksum,
        allChecksumsVerified: r.allChecksumsVerified,
        workers: r.workers,
        runs: r.runs,
    };
});

const canPass = computed(
    () => !running.value && result.value !== null && result.value.allChecksumsVerified,
);

const liveMessage = computed(() => {
    if (running.value) {
        return t('tests.benchmark.liveAnnounce', {
            state: t('tests.benchmark.liveRunning', { percent: progressPct.value }),
        });
    }
    if (result.value) {
        return t('tests.benchmark.liveAnnounce', {
            state: t('tests.benchmark.liveDone', {
                score: overall.value === null ? '—' : Math.round(overall.value),
            }),
        });
    }
    return t('tests.benchmark.liveAnnounce', { state: t('tests.benchmark.liveAborted') });
});

/* ------------------------------ actions ------------------------------ */

function terminateWorker(): void {
    worker?.terminate();
    worker = null;
}

function stopClock(): void {
    if (clockTimer !== null) {
        clearInterval(clockTimer);
        clockTimer = null;
    }
}

function startClock(): void {
    stopClock();
    startedAt.value = Date.now();
    nowMs.value = startedAt.value;
    clockTimer = window.setInterval(() => {
        nowMs.value = Date.now();
    }, 250);
}

function run(): void {
    terminateWorker();
    error.value = null;
    result.value = null;
    progress.value = 0;
    activePhase.value = null;
    phaseProgress.value = 0;
    phaseDone.value = {};
    running.value = true;
    suggest('benchmark', null);
    startClock();
    const epoch = benchEpoch.value;
    try {
        worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    } catch (err) {
        // A throwing constructor (CSP block, unsupported module workers) used to
        // leave running=true with no worker and no clock stop. Tear down exactly
        // as worker.onerror does.
        error.value = err instanceof Error ? err.message : String(err);
        running.value = false;
        stopClock();
        terminateWorker();
        return;
    }
    worker.onmessage = (ev: MessageEvent) => {
        if (benchEpoch.value !== epoch) return;
        const msg = ev.data as {
            type: string;
            progress?: number;
            phase?: BenchmarkPhase;
            index?: number;
            fraction?: number;
            value?: number;
            data?: BenchmarkResultData;
            message?: string;
        };
        if (msg.type === 'progress' && typeof msg.progress === 'number') {
            progress.value = msg.progress;
        } else if (msg.type === 'phase' && msg.phase) {
            activePhase.value = msg.phase;
            phaseProgress.value = 0;
            progress.value = Math.max(progress.value, (msg.index ?? 0) / 4);
        } else if (msg.type === 'phase-done' && msg.phase && typeof msg.value === 'number') {
            // A finished phase shows its own measured value, not the placeholder.
            phaseDone.value[msg.phase] = msg.value;
        } else if (msg.type === 'phase-progress' && typeof msg.fraction === 'number') {
            phaseProgress.value = Math.min(1, Math.max(0, msg.fraction));
            progress.value = Math.min(1, ((activeIndex.value + msg.fraction) / 4));
        } else if (msg.type === 'result' && msg.data) {
            result.value = msg.data;
            progress.value = 1;
            activePhase.value = null;
            rememberRun();
            applySuggestion(msg.data);
        } else if (msg.type === 'done') {
            running.value = false;
            stopClock();
            terminateWorker();
        } else if (msg.type === 'error') {
            error.value = String(msg.message ?? 'error');
            running.value = false;
            stopClock();
            terminateWorker();
        }
    };
    worker.onerror = (ev: ErrorEvent) => {
        if (benchEpoch.value !== epoch) return;
        error.value = ev.message;
        running.value = false;
        stopClock();
        terminateWorker();
    };
    worker.postMessage({
        type: 'run',
        config: { mode: mode.value, runs: modeRuns.value, targetMs: MODE_TARGET_MS[mode.value] },
    });
}

const activeIndex = computed(() => {
    if (activePhase.value === null) return 0;
    return Math.max(0, phaseDefs.findIndex(p => p.key === activePhase.value));
});

function abort(): void {
    worker?.postMessage({ type: 'abort' });
    terminateWorker();
    running.value = false;
    stopClock();
    progress.value = 0;
    activePhase.value = null;
    suggest('benchmark', null);
}

function rememberRun(): void {
    const entry: BenchHistoryEntry = {
        at: Date.now(),
        mode: mode.value,
        overall: overall.value ?? 0,
        cpuSingle: normScores.value.cpuSingle,
        cpuMulti: normScores.value.cpuMulti,
        memory: normScores.value.memory,
        gpu: normScores.value.gpu,
        stability: spread.value,
    };
    history.value = pushHistory(history.value, entry);
    writeHistory(history.value);
    compareIndex.value = 0;
    compareOpen.value = false;
}

function applySuggestion(r: BenchmarkResultData): void {
    const s = spread.value;
    if (!r.allChecksumsVerified) {
        suggest('benchmark', {
            verdict: 'fail',
            reasonKey: 'tests.benchmark.checksumTitle',
        });
        return;
    }
    if (s !== null && !isStable(s)) {
        // A completed run is not a verdict: an unstable result is not evidence
        // that the machine is healthy, so no Accept button is offered. The
        // variance is reported in the metrics and the results block instead.
        suggest('benchmark', null);
        return;
    }
    suggest('benchmark', {
        verdict: 'pass',
        reasonKey: 'tests.benchmark.suggestionPass',
    });
}

watch(running, v => {
    if (!v) stopClock();
});

// The gauge diameter follows the viewport: 132 desktop, 112 on a phone.
const narrowQuery = window.matchMedia('(max-width: 639px)');
let gaugeObserver: ResizeObserver | null = null;
const gaugeGrid = ref<HTMLElement | null>(null);
const measureGaugeColumn = (): void => {
    const el = gaugeGrid.value;
    if (!el) return;
    const cols = getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length || 4;
    const gap = parseFloat(getComputedStyle(el).columnGap || '0') || 0;
    const width = (el.clientWidth - gap * (cols - 1)) / cols;
    if (width > 0) gaugeColumnWidth.value = width;
};
// The grid only exists once a run starts, so the observer is (re)attached
// whenever the element appears or disappears.
watch(gaugeGrid, el => {
    gaugeObserver?.disconnect();
    gaugeObserver = null;
    if (!el) return;
    gaugeObserver = new ResizeObserver(measureGaugeColumn);
    gaugeObserver.observe(el);
    measureGaugeColumn();
});
narrowViewport.value = narrowQuery.matches;
const onNarrowChange = (e: MediaQueryListEvent): void => {
    narrowViewport.value = e.matches;
};
onMounted(() => narrowQuery.addEventListener('change', onNarrowChange));

onUnmounted(() => {
    gaugeObserver?.disconnect();
    narrowQuery.removeEventListener('change', onNarrowChange);
    benchEpoch.value += 1;
    terminateWorker();
    stopClock();
    suggest('benchmark', null);
});
</script>

<style scoped>
.bench {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    min-width: 0;
}

/* ---------------- pre-run hero ---------------- */
.bench__hero {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
    gap: var(--sp-8);
    align-items: center;
}
.bench__hero-copy {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
}
.bench__eyebrow {
    font-family: var(--font-mono);
    font-size: var(--fs-2xs);
    letter-spacing: var(--ls-wide);
    text-transform: uppercase;
    color: var(--color-accent-text);
}
.bench__hero-title {
    margin: 0;
    font-size: var(--fs-4xl);
    font-weight: var(--fw-semibold);
    letter-spacing: var(--ls-display);
    line-height: var(--lh-tight);
}
.bench__hero-sub {
    margin: 0;
    max-width: 46ch;
    color: var(--color-text-3);
    font-size: var(--fs-md);
    line-height: var(--lh-normal);
}
.bench__hero-actions {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    flex-wrap: wrap;
}
.bench__duration {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1-5);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-2);
}
.bench__tip {
    margin-top: var(--sp-1);
}
.bench__tip-text {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
}
.bench__hero-visual {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-4);
}
.bench__dial {
    position: relative;
    display: grid;
    place-items: center;
    width: 200px;
    height: 200px;
}
.bench__dial-ring {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    border: 1px solid var(--color-border-strong);
    background: radial-gradient(circle at 50% 50%, var(--color-accent-soft), transparent 68%);
    box-shadow: 0 0 0 6px var(--color-accent-soft);
}
.bench__dial-ring--inner {
    inset: 22px;
    border-color: var(--color-accent-line);
    box-shadow: none;
}
.bench__dial-ticks {
    position: absolute;
    inset: 10px;
    border-radius: 50%;
    background: repeating-conic-gradient(
        var(--color-border-strong) 0deg 1deg,
        transparent 1deg 12deg
    );
    mask: radial-gradient(circle, transparent 62%, #000 63%);
    -webkit-mask: radial-gradient(circle, transparent 62%, #000 63%);
}
.bench__dial-core {
    position: relative;
    display: grid;
    place-items: center;
    width: 84px;
    height: 84px;
    border-radius: 50%;
    border: 1px solid var(--color-accent-line);
    background: var(--color-surface-2);
    color: var(--color-accent-text);
    box-shadow: var(--glow-accent);
}
.bench__hero-legend {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--sp-2) var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
.bench__hero-legend li {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1-5);
    min-width: 0;
}
.bench__legend-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex: none;
}
.bench__legend-dot--1 { background: var(--color-data-1); }
.bench__legend-dot--2 { background: var(--color-data-2); }
.bench__legend-dot--3 { background: var(--color-data-3); }
.bench__legend-dot--4 { background: var(--color-data-4); }

/* ---------------- running cluster ---------------- */
.bench__cluster {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 320px);
    gap: var(--sp-6);
    align-items: start;
}
.bench__gauges {
    display: grid;
    /* Four across, 2x2 under 900px: each ring keeps its own column and the
       cards never overlap. */
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--sp-3);
}
.bench__gauge {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-2);
    /* The active frame is the same card shape for whichever gauge is running,
       so switching the highlight never shifts the layout. */
    padding: var(--sp-3) var(--sp-2);
    border-radius: var(--radius-lg);
    border: 1px solid var(--color-border);
    background: var(--color-surface-1);
    transition: border-color var(--dur-2) var(--ease-out), background var(--dur-2) var(--ease-out);
}
.bench__gauge--active {
    border-color: var(--color-accent-line);
    background: var(--color-accent-soft);
    box-shadow: 0 0 0 4px var(--color-accent-soft);
}
.bench__gauge--active :deep(.kit-gauge__value) {
    color: var(--color-accent-text);
}
.bench__gauge-ring {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
}
/* The ring carries the sub-score number only; the label and the raw value live
   in the foot below, so the kit's own centre block is hidden (its aria-label
   stays on the svg). */
.bench__gauge-kit :deep(.kit-gauge__center) {
    display: none;
}
.bench__gauge-ring-text {
    position: absolute;
    font-size: var(--fs-xl);
    font-weight: var(--fw-semibold);
    font-variant-numeric: tabular-nums;
    color: var(--color-text);
    pointer-events: none;
}
.bench__gauge--active .bench__gauge-ring-text {
    color: var(--color-accent-text);
}
.bench__gauge-live {
    /* In the foot, below the label: clear of the ring's arc. */
    padding: 0 var(--sp-1);
    border-radius: var(--radius-pill);
    background: var(--color-accent);
    color: var(--color-on-accent);
    font-size: var(--fs-2xs);
    font-weight: var(--fw-medium);
    letter-spacing: var(--ls-wide);
    text-transform: uppercase;
    animation: bench-pulse 1.6s var(--ease-in-out) infinite;
}
.bench__gauge-foot {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-width: 0;
    text-align: center;
}
.bench__gauge-label {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
}
.bench__gauge-value {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
    color: var(--color-text);
}
.bench__gauge-unit {
    margin-left: 2px;
    font-size: var(--fs-2xs);
    font-weight: var(--fw-regular);
    color: var(--color-text-3);
}
@keyframes bench-pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.45; }
}
@media (prefers-reduced-motion: reduce) {
    .bench__gauge-live { animation: none; }
    .bench__gauge { transition: none; }
}

.bench__side {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
}
.bench__progress {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
}
.bench__progress-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--sp-2);
}
.bench__progress-label {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
.bench__progress-pct {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: var(--fs-sm);
    color: var(--color-text);
}
.bench__bar {
    position: relative;
    height: 6px;
    border-radius: var(--radius-pill);
    background: var(--color-surface-4);
    overflow: hidden;
}
.bench__bar-fill {
    display: block;
    height: 100%;
    border-radius: var(--radius-pill);
    background: var(--color-accent);
    transition: width var(--dur-3) var(--ease-out);
}
.bench__clocks {
    display: flex;
    gap: var(--sp-4);
}
.bench__clock {
    display: inline-flex;
    flex-direction: column;
    gap: 2px;
}
.bench__clock-label {
    font-size: var(--fs-2xs);
    letter-spacing: var(--ls-wide);
    text-transform: uppercase;
    color: var(--color-text-3);
}
.bench__clock-value {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: var(--fs-md);
    color: var(--color-text);
}
.bench__phases {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    margin: 0;
    padding: 0;
    list-style: none;
}
.bench__phase {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: 30px;
    padding: var(--sp-1) var(--sp-2);
    border-radius: var(--radius-sm);
    border: 1px solid transparent;
    font-size: var(--fs-sm);
    color: var(--color-text-3);
}
.bench__phase--running {
    border-color: var(--color-accent-line);
    background: var(--color-accent-soft);
    color: var(--color-text);
}
.bench__phase--done {
    color: var(--color-text-2);
}
.bench__phase-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    flex: none;
    color: var(--color-text-3);
}
.bench__phase--running .bench__phase-icon { color: var(--color-accent-text); }
.bench__phase--done .bench__phase-icon { color: var(--color-success); }
.bench__phase-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    border: 1px solid var(--color-border-strong);
}
.bench__phase-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.bench__phase-score {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: var(--fs-xs);
    color: var(--color-text);
}
.bench__phase-score--muted { color: var(--color-text-3); }
.bench__phase-state {
    font-size: var(--fs-2xs);
    letter-spacing: var(--ls-wide);
    text-transform: uppercase;
    color: var(--color-text-3);
}
.bench__actions {
    display: flex;
    gap: var(--sp-2);
}

/* ---------------- results ---------------- */
.bench__results {
    display: flex;
    flex-direction: column;
    gap: var(--sp-6);
}
.bench__overall {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sp-4);
    padding: var(--sp-5);
    border-radius: var(--radius-xl);
    border: 1px solid var(--color-border);
    background:
        radial-gradient(70% 90% at 20% 0%, var(--color-accent-soft), transparent 70%),
        var(--color-surface-2);
}
.bench__overall-main {
    display: flex;
    align-items: center;
    gap: var(--sp-5);
    flex-wrap: wrap;
    width: 100%;
}
.bench__overall-side {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sp-2);
    min-width: 0;
    flex: 1 1 14rem;
}
.bench__overall-caption {
    margin: 0;
    max-width: 34ch;
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
.bench__subs {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: var(--sp-4);
}
.bench__sub {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface-1);
}
.bench__sub-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--sp-2);
}
.bench__sub-label {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
.bench__sub-spread {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: var(--fs-2xs);
    color: var(--color-text-3);
}
.bench__ref {
    position: relative;
    height: 8px;
    margin: var(--sp-2) 0 var(--sp-1);
    border-radius: var(--radius-pill);
    background: var(--color-surface-4);
}
.bench__ref-fill {
    position: absolute;
    inset: 0 auto 0 0;
    border-radius: var(--radius-pill);
    background: var(--color-accent);
    opacity: 0.85;
}
.bench__ref-marker {
    position: absolute;
    top: -3px;
    width: 2px;
    height: 14px;
    border-radius: 1px;
}
/* Distinct shapes as well as tones: the laptop marker is a hollow ring, the
   desktop marker a filled diamond, so the legend can match them exactly. */
.bench__ref-marker--laptop {
    width: 8px;
    height: 8px;
    top: 0;
    border: 2px solid var(--color-data-2);
    border-radius: 50%;
    background: transparent;
}
.bench__ref-marker--desktop {
    width: 8px;
    height: 8px;
    top: 0;
    border-radius: 1px;
    background: var(--color-data-4);
    transform: rotate(45deg);
}
.bench__ref-legend {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    font-size: var(--fs-2xs);
    color: var(--color-text-3);
}
.bench__ref-key {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1-5);
    flex-wrap: wrap;
}
.bench__ref-swatch {
    display: inline-block;
    width: 8px;
    height: 8px;
    margin-left: var(--sp-1);
}
/* Same shapes as the markers above, so the key is readable. */
.bench__ref-swatch--laptop {
    border: 2px solid var(--color-data-2);
    border-radius: 50%;
    background: transparent;
}
.bench__ref-swatch--desktop {
    border-radius: 1px;
    background: var(--color-data-4);
    transform: rotate(45deg);
}
.bench__gpu-note { margin: 0; }

.bench__history {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding-top: var(--sp-4);
    border-top: 1px solid var(--color-border);
}
.bench__history-head {
    display: flex;
    align-items: baseline;
    gap: var(--sp-3);
}
.bench__history-title {
    margin: 0;
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
}
.bench__count {
    font-family: var(--font-mono);
    font-size: var(--fs-2xs);
    letter-spacing: var(--ls-wide);
    text-transform: uppercase;
    color: var(--color-text-3);
}
.bench__table-wrap {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
    max-width: 100%;
    overflow-x: auto;
}
.bench__table {
    width: 100%;
    min-width: 320px;
    border-collapse: collapse;
    font-size: var(--fs-sm);
}
.bench__table th {
    padding: var(--sp-2) var(--sp-3);
    text-align: left;
    font-size: var(--fs-2xs);
    font-weight: var(--fw-medium);
    letter-spacing: var(--ls-wide);
    text-transform: uppercase;
    color: var(--color-text-3);
    border-bottom: 1px solid var(--color-border);
    white-space: nowrap;
}
.bench__table td {
    padding: var(--sp-2) var(--sp-3);
    border-bottom: 1px solid var(--color-border);
    vertical-align: middle;
}
.bench__row--current {
    background: var(--color-accent-soft);
}
.bench__date {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-2);
    white-space: nowrap;
}
.bench__mode {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
.bench__score {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
    white-space: nowrap;
}
.bench__delta {
    font-size: var(--fs-2xs);
    font-weight: var(--fw-regular);
}
/* The delta is its own column now, so it needs no left margin. */
.bench__change {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}
.bench__trend {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    flex-wrap: wrap;
}
.bench__trend-title {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
.bench__compare {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3);
    border-radius: var(--radius-md);
    border: 1px solid var(--color-border);
    background: var(--color-surface-2);
}
.bench__compare-title {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
.bench__compare-list {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
}
.bench__compare-item {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1-5);
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
.bench__compare-value {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
}
.bench__delta--up { color: var(--color-success); }
.bench__delta--down { color: var(--color-danger); }
.bench__delta--muted { color: var(--color-text-3); }

/* ---------------- controls / aside ---------------- */
.bench__control-hint {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
.bench__control-spacer {
    flex: 1;
}
.bench__stability {
    display: flex;
    flex-direction: column;
    gap: 2px;
}
.bench__stability-value {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: var(--fs-xl);
    font-weight: var(--fw-semibold);
}
.bench__stability-value--ok { color: var(--color-success); }
.bench__stability-value--warn { color: var(--color-warning); }
.bench__stability-value--muted { color: var(--color-text-3); }
.bench__stability-hint {
    font-size: var(--fs-2xs);
    color: var(--color-text-3);
}
.bench__legend {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
}
.bench__legend-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--sp-2);
    font-size: var(--fs-xs);
}
.bench__legend-row dt {
    color: var(--color-text-3);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.bench__legend-row dd {
    margin: 0;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    color: var(--color-text);
    white-space: nowrap;
}
.bench__error-detail {
    display: block;
    margin-top: var(--sp-1);
    font-family: var(--font-mono);
    font-size: var(--fs-2xs);
    color: inherit;
}
.bench__sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
}

@media (max-width: 639px) {
    /* The table keeps every column on a phone; it scrolls sideways instead. */
    .bench__table {
        min-width: 0;
    }
    .bench__table th,
    .bench__table td {
        padding: var(--sp-2) var(--sp-2);
    }
    .bench__date {
        white-space: normal;
    }
    .bench__overall {
        padding: var(--sp-4);
    }
}

@media (max-width: 1599px) {
    /* Four 132px rings need ~570px; beside a 320px phase list the visual column
       is only ~410px, so the rings would have to shrink. Stack the cluster
        (gauges full width, phase list underneath) until the stage is wide
       enough for both at full size. */
    .bench__cluster {
        grid-template-columns: minmax(0, 1fr);
    }
}

@media (max-width: 1023px) {
    .bench__hero {
        grid-template-columns: minmax(0, 1fr);
    }
    .bench__hero-visual {
        display: none;
    }
}

@media (max-width: 899px) {
    /* 2x2 under 900px, as the brief asks. */
    .bench__gauges {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}
</style>