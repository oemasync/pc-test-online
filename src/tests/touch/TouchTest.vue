<template>
  <TestLayout
    :test-id="id"
    :title="t('tests.touch.title')"
    :details="details"
    :metrics="metrics"
    :can-pass="false"
  >
    <template #instructions>
      {{ t('tests.touch.instructions') }}
    </template>

    <template #visual>
      <div
        v-if="!supported"
        class="tt__stage"
      >
        <KitEmptyState
          :icon="Hand"
          :title="t('tests.touch.unsupportedTitle')"
          :body="t('tests.touch.unsupportedBody')"
        />
      </div>
      <TouchSurface
        v-else
        class="tt__surface"
        :tab="tab"
        :covered="grid.hit"
        :targets="targets"
        :hit-targets="hitTargets"
        :active-count="activeCount"
        :reset-token="resetToken"
        @update:tab="setTab"
        @point="onPoint"
        @done="markDone"
        @reset="reset"
      />
    </template>

    <template #controls>
      <KitButton
        v-if="supported"
        size="sm"
        variant="secondary"
        @click="reset"
      >
        {{ t('tests.touch.reset') }}
      </KitButton>
      <span
        v-if="supported"
        class="tt__control-note"
      >
        {{ t('tests.touch.surfaceHint') }}
      </span>
    </template>

    <template #metrics>
      <KitStatGrid :min-width="150">
        <KitMetric
          :label="t('tests.touch.metrics.coverage')"
          :value="coverageText"
          :tone="kitTone(coverageTone)"
        />
        <KitMetric
          :label="t('tests.touch.metrics.deadZones')"
          :value="String(summary.deadZones)"
          :tone="kitTone(summary.deadZones === 0 && summary.covered > 0 ? 'success' : 'neutral')"
        />
        <KitMetric
          :label="t('tests.touch.metrics.maxTouches')"
          :value="String(maxSeen)"
          :tone="kitTone(maxSeen >= 2 ? 'success' : 'neutral')"
        />
        <KitMetric
          :label="t('tests.touch.metrics.precisionPx')"
          :value="precisionText"
          :unit="precisionText === '—' ? '' : t('tests.touch.pxUnit')"
          :tone="kitTone(precisionTone)"
        />
        <KitMetric
          :label="t('tests.touch.metrics.penPressure')"
          :value="penReported ? t('tests.touch.yes') : t('tests.touch.no')"
        />
        <KitMetric
          :label="t('tests.touch.metrics.touchPoints')"
          :value="String(maxTouchPoints)"
        />
      </KitStatGrid>
    </template>

    <template #aside>
      <div class="tt__aside">
        <KitSection
          :title="t('tests.touch.tabCoverage')"
          :level="3"
        >
          <p class="tt__aside-note">
            {{ t('tests.touch.coverageHint') }}
          </p>
        </KitSection>
        <KitSection
          :title="t('tests.touch.tabPen')"
          :level="3"
        >
          <p class="tt__aside-note">
            {{ penSeen ? t('tests.touch.penHint') : t('tests.touch.penNone') }}
          </p>
        </KitSection>
      </div>
    </template>

    <template #default>
      <p
        class="tt__sr"
        role="status"
        aria-live="polite"
      >
        {{ announcement }}
      </p>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { Hand } from 'lucide-vue-next';
import TestLayout from '@/ui/TestLayout.vue';
import KitStatGrid from '@/ui/kit/KitStatGrid.vue';
import KitMetric from '@/ui/kit/KitMetric.vue';
import KitSection from '@/ui/kit/KitSection.vue';
import KitButton from '@/ui/kit/KitButton.vue';
import KitEmptyState from '@/ui/kit/KitEmptyState.vue';
import TouchSurface from './TouchSurface.vue';
import { setMetrics, suggest } from '@/core/results';
import type { Metric, Tone } from '@/core/types';
import {
    GRID_COLUMNS,
    GRID_ROWS,
    coverageReducer,
    coverageSummary,
    createCoverageState,
    createPointerTracker,
    evaluateVerdict,
    hasPen,
    pointerTrackerReducer,
    precisionOffset,
    precisionTargets,
} from './logic';

interface PointPayload {
    type: 'down' | 'move' | 'up';
    x: number;
    y: number;
    pointerId: number;
    pointerType: string;
    pressure: number;
    tiltX: number;
    tiltY: number;
    twist: number;
}

const id = 'touch';
const { t } = useI18n();

const maxTouchPoints = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints || 0;
const supported = maxTouchPoints > 0;

const tab = ref('coverage');
const state = ref(createCoverageState(GRID_ROWS, GRID_COLUMNS));
const tracker = ref(createPointerTracker());
const pointerTypes = ref<string[]>([]);
const resetToken = ref(0);
const doneMarked = ref(false);
const taps = ref<{ x: number; y: number }[]>([]);

const targets = precisionTargets();

const grid = computed(() => state.value.grid);
const summary = computed(() => coverageSummary(grid.value));
const activeCount = computed(() => tracker.value.active.size);
const maxSeen = computed(() => tracker.value.maxSimultaneous);
const penSeen = computed(() => hasPen(pointerTypes.value));
const penReported = computed(() => pointerTypes.value.includes('pen'));

const hitTargets = computed(() => {
    const hit = new Set<number>();
    taps.value.forEach(tap => {
        targets.forEach((target, index) => {
            // targets are fractions; taps are fractions too (set below)
            if (Math.hypot(tap.x - target.x, tap.y - target.y) <= 0.06) hit.add(index);
        });
    });
    return hit;
});

const precision = computed(() =>
    precisionOffset(targets, taps.value, 0.06),
);

function format(value: number, digits: number, suffix = ''): string {
    if (!Number.isFinite(value)) return '—';
    return `${value.toLocaleString(undefined, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    })}${suffix}`;
}

const coverageText = computed(() =>
    summary.value.covered === 0 ? '—' : format(summary.value.ratio * 100, 0, '%'),
);

type MetricTone = Tone;

/** KitMetric's own tone scale differs from the core Tone scale. */
function kitTone(tone: MetricTone): 'default' | 'accent' | 'success' | 'warning' | 'danger' {
    return tone === 'info' ? 'accent' : tone === 'neutral' ? 'default' : tone;
}

const coverageTone = computed<MetricTone>(() => {
    if (summary.value.covered === 0) return 'neutral';
    if (summary.value.deadZones === 0) return 'success';
    if (summary.value.ratio >= 0.8) return 'warning';
    return 'neutral';
});

const precisionText = computed(() =>
    Number.isFinite(precision.value.averageOffset)
        ? format(precision.value.averageOffset, 1)
        : '—',
);

const precisionTone = computed<MetricTone>(() => {
    if (!Number.isFinite(precision.value.averageOffset)) return 'neutral';
    return precision.value.averageOffset <= 12 ? 'success' : 'warning';
});

const details = computed<Record<string, string | number | boolean>>(() => ({
    maxTouchPoints,
    maxSimultaneous: maxSeen.value,
    coveredCells: summary.value.covered,
    totalCells: summary.value.total,
    coverageRatio: Math.round(summary.value.ratio * 1000) / 10,
    hasDeadZones: summary.value.deadZones > 0,
    deadZones: summary.value.deadZones,
    penDetected: penSeen.value,
    pressureReported: penReported.value,
    precisionPx: Number.isFinite(precision.value.averageOffset)
        ? Math.round(precision.value.averageOffset * 10) / 10
        : -1,
    precisionTaps: precision.value.taps,
    coverageMarkedDone: doneMarked.value,
}));

const metrics = computed<Metric[]>(() => [
    {
        key: 'coverage',
        labelKey: 'tests.touch.metrics.coverage',
        value: coverageText.value,
        tone: coverageTone.value,
    },
    {
        key: 'deadZones',
        labelKey: 'tests.touch.metrics.deadZones',
        value: summary.value.deadZones,
        tone:
            summary.value.covered > 0 && summary.value.deadZones === 0
                ? ('success' as const)
                : ('neutral' as const),
    },
    {
        key: 'maxTouches',
        labelKey: 'tests.touch.metrics.maxTouches',
        value: maxSeen.value,
        tone: maxSeen.value >= 2 ? ('success' as const) : ('neutral' as const),
    },
    {
        key: 'precisionPx',
        labelKey: 'tests.touch.metrics.precisionPx',
        value: precisionText.value,
        unit: precisionText.value === '—' ? undefined : t('tests.touch.pxUnit'),
        tone: precisionTone.value,
    },
    {
        key: 'penPressure',
        labelKey: 'tests.touch.metrics.penPressure',
        value: penReported.value,
        tone: 'neutral' as const,
    },
    {
        key: 'touchPoints',
        labelKey: 'tests.touch.metrics.touchPoints',
        value: maxTouchPoints,
        tone: 'neutral' as const,
    },
]);

const announcement = computed(() => {
    if (!supported) return '';
    if (summary.value.covered === 0) return '';
    if (summary.value.deadZones === 0) {
        return t('tests.touch.a11yAnnounceDone', { total: summary.value.total });
    }
    return t('tests.touch.a11yAnnounce', {
        covered: summary.value.covered,
        total: summary.value.total,
    });
});

function setTab(value: string | number): void {
    tab.value = String(value);
}

function onPoint(payload: PointPayload): void {
    if (!pointerTypes.value.includes(payload.pointerType)) {
        pointerTypes.value = [...pointerTypes.value, payload.pointerType];
    }
    if (payload.type === 'down') {
        tracker.value = pointerTrackerReducer(tracker.value, {
            type: 'down',
            sample: {
                pointerId: payload.pointerId,
                x: payload.x,
                y: payload.y,
                pointerType: payload.pointerType,
                timestamp: Date.now(),
            },
        });
        // Precision taps are recorded against the full target list.
        if (tab.value === 'precision') {
            taps.value = [...taps.value, { x: payload.x, y: payload.y }];
        }
    } else if (payload.type === 'move') {
        tracker.value = pointerTrackerReducer(tracker.value, {
            type: 'move',
            sample: {
                pointerId: payload.pointerId,
                x: payload.x,
                y: payload.y,
                pointerType: payload.pointerType,
                timestamp: Date.now(),
            },
        });
    } else {
        tracker.value = pointerTrackerReducer(tracker.value, {
            type: 'up',
            pointerId: payload.pointerId,
        });
    }

    if (payload.type !== 'up') {
        state.value = coverageReducer(state.value, {
            type: 'markPath',
            samples: [
                {
                    pointerId: payload.pointerId,
                    x: payload.x,
                    y: payload.y,
                    pointerType: payload.pointerType,
                    timestamp: Date.now(),
                },
            ],
        });
        syncSuggestion();
    }
}

function markDone(): void {
    doneMarked.value = true;
    syncSuggestion();
}

function reset(): void {
    state.value = createCoverageState(GRID_ROWS, GRID_COLUMNS);
    tracker.value = createPointerTracker();
    taps.value = [];
    doneMarked.value = false;
    resetToken.value += 1;
    syncSuggestion();
}

function syncSuggestion(): void {
    setMetrics(id, metrics.value);
    const verdict = evaluateVerdict({
        coverage: summary.value.ratio,
        deadZones: summary.value.deadZones,
        maxTouches: maxSeen.value,
    });
    if (!verdict || !doneMarked.value) {
        suggest(id, null);
        return;
    }
    suggest(id, {
        verdict: verdict.verdict,
        reasonKey: verdict.reasonKey,
        params: verdict.params,
    });
}

// Metrics and the suggested verdict are derived state: refresh them whenever the
// evidence changes, not only when a pointer event happens to arrive.
watch(
    [metrics, doneMarked, () => summary.value.ratio, () => maxSeen.value],
    () => syncSuggestion(),
    { immediate: true },
);

onUnmounted(() => {
    suggest(id, null);
});
</script>

<style scoped>
.tt__stage {
    display: grid;
    place-items: center;
    min-height: 320px;
    width: 100%;
}
.tt__surface {
    width: 100%;
}
.tt__control-note {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
    max-width: 48ch;
}
.tt__aside {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
}
.tt__aside-note {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
    margin: 0;
    line-height: var(--lh-normal);
}
.tt__sr {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
}
</style>