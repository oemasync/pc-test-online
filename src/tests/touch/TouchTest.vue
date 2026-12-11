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
      <div v-if="!supported" class="tt__stage">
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
        :finished="doneMarked"
        @update:tab="setTab"
        @point="onPoint"
        @done="markDone"
        @reset="reset"
        @resize="surfaceSize = $event"
      />
    </template>

    <!-- One Reset, in the surface's own Done/Reset/Fullscreen row. -->
    <template #controls>
      <!-- A finished sweep with one finger offers no verdict (the pass needs
           two), so say why and what to try next instead of leaving the Done
           press unexplained. -->
      <span v-if="supported" class="tt__control-note">
        {{ controlNote }}
      </span>
    </template>

    <template #aside>
      <div class="tt__aside">
        <!-- Pen status is stated once. The hint under the surface already
             carries the per-tab copy, so nothing is repeated here. -->
        <KitSection :title="t('tests.touch.tabPen')" :level="3">
          <p class="tt__aside-note">
            {{ penStatus }}
          </p>
        </KitSection>
      </div>
    </template>

    <template #default>
      <p class="tt__sr" role="status" aria-live="polite">
        {{ announcement }}
      </p>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Hand } from 'lucide-vue-next'
import TestLayout from '@/ui/TestLayout.vue'
import { useDeviceProfile } from '@/ui/shell/useDeviceProfile'
import KitSection from '@/ui/kit/KitSection.vue'
import KitEmptyState from '@/ui/kit/KitEmptyState.vue'
import TouchSurface from './TouchSurface.vue'
import { setMetrics, suggest } from '@/core/results'
import type { Metric, Tone } from '@/core/types'
import {
  GRID_COLUMNS,
  GRID_ROWS,
  coverageReducer,
  coverageSummary,
  createCoverageState,
  createPointerTracker,
  evaluatePhoneVerdict,
  PHONE_COVERAGE_THRESHOLD,
  evaluateVerdict,
  hasPen,
  pointerTrackerReducer,
  precisionInPixels,
  precisionTargets,
} from './logic'

interface PointPayload {
  type: 'down' | 'move' | 'up'
  x: number
  y: number
  pointerId: number
  pointerType: string
  pressure: number
  tiltX: number
  tiltY: number
  twist: number
}

const id = 'touch'
const { t } = useI18n()

const maxTouchPoints = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints || 0
const supported = maxTouchPoints > 0

// D3: a phone or tablet runs the tailored sweep and its own pass rule; desktop
// keeps the strict every-cell rule and the 3x3 precision targets.
const { profile } = useDeviceProfile()
const touchMode = computed(() => profile.value !== 'desktop')

const tab = ref('coverage')
const state = ref(createCoverageState(GRID_ROWS, GRID_COLUMNS))
const tracker = ref(createPointerTracker())
const pointerTypes = ref<string[]>([])
const resetToken = ref(0)
const doneMarked = ref(false)
const taps = ref<{ x: number; y: number }[]>([])

const targets = precisionTargets()

const grid = computed(() => state.value.grid)
const summary = computed(() => coverageSummary(grid.value))
const activeCount = computed(() => tracker.value.active.size)
const maxSeen = computed(() => tracker.value.maxSimultaneous)
const penSeen = computed(() => hasPen(pointerTypes.value))

/* Pen status is stated once, in the aside, so the copy cannot drift. */
const penStatus = computed(() =>
  penSeen.value ? t('tests.touch.penHint') : t('tests.touch.penNone'),
)
const penReported = computed(() => pointerTypes.value.includes('pen'))

/* Done on a fully painted surface with only one finger produced no verdict at
 * all, which read as a dead button. Point at the multi-touch check instead. */
const controlNote = computed(() => {
  // The phone rule passes at 98% with two fingers, so the "add a second finger"
  // nudge belongs from that threshold — waiting for 100% left a phone that was
  // already passing one short of the verdict with no hint.
  const ratio = summary.value.total === 0 ? 0 : summary.value.covered / summary.value.total
  const reached = touchMode.value ? ratio >= PHONE_COVERAGE_THRESHOLD : ratio >= 1
  return doneMarked.value && reached && maxSeen.value < 2
    ? t('tests.touch.multiTouchHint')
    : t('tests.touch.surfaceHint')
})

const hitTargets = computed(() => {
  const hit = new Set<number>()
  taps.value.forEach((tap) => {
    targets.forEach((target, index) => {
      // targets are fractions; taps are fractions too (set below)
      if (Math.hypot(tap.x - target.x, tap.y - target.y) <= 0.06) hit.add(index)
    })
  })
  return hit
})

/* The surface's measured size in CSS pixels. The precision offset is a
 * fraction of the surface, so without this the reading is unitless. */
const surfaceSize = ref({ width: 0, height: 0 })

const precision = computed(() => precisionInPixels(targets, taps.value, surfaceSize.value, 0.06))

function format(value: number, digits: number, suffix = ''): string {
  if (!Number.isFinite(value)) return '—'
  return `${value.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}${suffix}`
}

const coverageText = computed(() =>
  summary.value.covered === 0 ? '—' : format(summary.value.ratio * 100, 0, '%'),
)

type MetricTone = Tone

const coverageTone = computed<MetricTone>(() => {
  if (summary.value.covered === 0) return 'neutral'
  // A phone passes at 98% with two fingers; colouring that reading 'warning'
  // after the verdict said Pass contradicted the dock.
  if (touchMode.value) {
    const phonePass =
      summary.value.total > 0 &&
      summary.value.ratio >= PHONE_COVERAGE_THRESHOLD &&
      maxSeen.value >= 2
    if (phonePass) return 'success'
  }
  if (summary.value.deadZones === 0) return 'success'
  if (summary.value.ratio >= 0.8) return 'warning'
  return 'neutral'
})

const precisionText = computed(() =>
  Number.isFinite(precision.value.averageOffset) ? format(precision.value.averageOffset, 1) : '—',
)

const precisionTone = computed<MetricTone>(() => {
  if (!Number.isFinite(precision.value.averageOffset)) return 'neutral'
  // 12 px is the same tolerance the fractional helper used (0.06 of a
  // 200 px surface); above it the tap is visibly off target.
  return precision.value.averageOffset <= 12 ? 'success' : 'warning'
})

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
}))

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
    // Unpainted cells are only "dead" once the user has finished: before
    // Done the sweep is still running, so the reading is an em dash.
    value: doneMarked.value ? summary.value.deadZones : '—',
    tone:
      doneMarked.value && summary.value.covered > 0 && summary.value.deadZones === 0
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
    // A unit is only meaningful next to a real number, never next to an em dash.
    unit: Number.isFinite(precision.value.averageOffset) ? t('tests.touch.pxUnit') : undefined,
    tone: precisionTone.value,
  },
  {
    key: 'penPressure',
    labelKey: 'tests.touch.metrics.penPressure',
    value: penReported.value ? t('tests.touch.yes') : t('tests.touch.no'),
    tone: 'neutral' as const,
  },
  {
    key: 'touchPoints',
    labelKey: 'tests.touch.metrics.touchPoints',
    value: maxTouchPoints,
    tone: 'neutral' as const,
  },
])

const announcement = computed(() => {
  if (!supported) return ''
  if (summary.value.covered === 0) return ''
  if (summary.value.deadZones === 0) {
    return t('tests.touch.a11yAnnounceDone', { total: summary.value.total })
  }
  return t('tests.touch.a11yAnnounce', {
    covered: summary.value.covered,
    total: summary.value.total,
  })
})

function setTab(value: string | number): void {
  tab.value = String(value)
}

function onPoint(payload: PointPayload): void {
  if (!pointerTypes.value.includes(payload.pointerType)) {
    pointerTypes.value = [...pointerTypes.value, payload.pointerType]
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
    })
    // Precision taps are recorded against the full target list.
    if (tab.value === 'precision') {
      taps.value = [...taps.value, { x: payload.x, y: payload.y }]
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
    })
  } else {
    tracker.value = pointerTrackerReducer(tracker.value, {
      type: 'up',
      pointerId: payload.pointerId,
    })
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
    })
    syncSuggestion()
  }
}

function markDone(): void {
  doneMarked.value = true
  syncSuggestion()
}

function reset(): void {
  state.value = createCoverageState(GRID_ROWS, GRID_COLUMNS)
  tracker.value = createPointerTracker()
  taps.value = []
  doneMarked.value = false
  resetToken.value += 1
  syncSuggestion()
}

function syncSuggestion(): void {
  setMetrics(id, metrics.value)
  const input = {
    covered: summary.value.covered,
    total: summary.value.total,
    maxTouches: maxSeen.value,
    finished: doneMarked.value,
  }
  const verdict = touchMode.value ? evaluatePhoneVerdict(input) : evaluateVerdict(input)
  if (!verdict) {
    suggest(id, null)
    return
  }
  suggest(id, {
    verdict: verdict.verdict,
    reasonKey: verdict.reasonKey,
    params: verdict.params,
  })
}

// Metrics and the suggested verdict are derived state: refresh them whenever the
// evidence changes, not only when a pointer event happens to arrive.
watch(
  [metrics, doneMarked, () => summary.value.ratio, () => maxSeen.value],
  () => syncSuggestion(),
  { immediate: true },
)

onUnmounted(() => {
  suggest(id, null)
})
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
