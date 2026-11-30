<template>
  <div class="panel">
    <div class="panel__top">
      <KitButton
        variant="primary"
        size="md"
        data-testid="refresh-start"
        :loading="running"
        @click="start"
      >
        <template #leading>
          <Activity :size="15" />
        </template>
        {{ running ? t('tests.display.refresh.measuring') : t('tests.display.refresh.start') }}
      </KitButton>
      <span class="panel__hint">{{ t('tests.display.refresh.focusHint') }}</span>
    </div>

    <div class="gauges">
      <KitGauge
        :value="gaugeValue"
        :min="0"
        :max="maxGauge"
        :label="t('tests.display.refresh.rate')"
        unit="Hz"
        :decimals="1"
        :caption="nearestText || undefined"
        :tone="gaugeTone"
        :zones="gaugeZones"
        :size="150"
      />
      <div class="gauges__side">
        <KitSparkline
          :values="frameSeries"
          :width="220"
          :height="56"
          :tone="running ? 'accent' : 'default'"
          fill
          :label="t('tests.display.refresh.frameTime')"
        />
        <div class="gauges__row">
          <span class="chip">{{ t('tests.display.refresh.jitter') }} {{ jitterText }}</span>
          <span
            class="chip"
            :class="{ 'chip--warn': dropped > 0 }"
          >{{ t('tests.display.refresh.dropped') }} {{ dropped }}</span>
          <span class="chip">{{ t('tests.display.refresh.samples') }} {{ sampleText }}</span>
        </div>
      </div>
    </div>

    <div class="motion">
      <div
        v-if="!reduced"
        class="motion__track"
        data-testid="motion-test"
      >
        <span
          class="motion__bar"
          :style="{ transform: `translateX(${barOffset}px)` }"
        />
      </div>
      <p
        v-else
        class="panel__hint"
        data-testid="motion-hidden"
      >
        {{ t('tests.display.refresh.motionHidden') }}
      </p>
    </div>

    <p
      class="refresh__sr"
      aria-live="polite"
      data-testid="refresh-announcement"
    >
      {{ announcement }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Activity } from 'lucide-vue-next'
import { KitButton, KitGauge, KitSparkline } from '@/ui/kit'
import { useReducedMotion } from '@/lib/useReducedMotion'
import {
    REFRESH_WINDOW_MS,
    estimateRefreshRate,
    formatMs,
    formatRefresh,
    frameIntervalsFromTimestamps,
} from './logic'
import type { RefreshRateEstimate } from './logic'

const emit = defineEmits<{
    (e: 'update:refresh', value: RefreshRateEstimate): void
    (e: 'update:jitter', value: number): void
    (e: 'update:dropped', value: number): void
}>()

const { t } = useI18n()
const { reduced } = useReducedMotion()

const running = ref(false)
const estimate = ref<RefreshRateEstimate | null>(null)
const frameSeries = ref<number[]>([])
const barOffset = ref(0)
let rafId: number | null = null
let startAt = 0
let lastFrame = 0
const timestamps: number[] = []

const gaugeValue = computed(() => estimate.value?.estimatedHz ?? 0)
const maxGauge = computed(() => Math.max(60, Math.ceil((estimate.value?.estimatedHz ?? 60) / 60) * 60))
const jitterText = computed(() =>
    estimate.value ? `${formatMs(estimate.value.frameJitterMs)} ms` : '—',
)
const dropped = computed(() => estimate.value?.droppedFrames ?? 0)
const sampleText = computed(() => estimate.value?.sampleCount ?? 0)
const nearestText = computed(() =>
    estimate.value ? `${t('tests.display.refresh.nearest')} ${estimate.value.nearestStandardHz} Hz` : '',
)
const gaugeTone = computed<'success' | 'warning' | 'accent'>(() => {
    if (!estimate.value) return 'accent'
    if (estimate.value.droppedFrames > 0) return 'warning'
    return 'success'
})
const gaugeZones = computed(() => {
    const max = maxGauge.value
    return [
        { from: 0, tone: 'warning' as const },
        { from: max * 0.5, tone: 'success' as const },
    ]
})
const announcement = computed(() =>
    estimate.value
        ? t('tests.display.refresh.announcement', {
              hz: formatRefresh(estimate.value.estimatedHz),
              std: estimate.value.nearestStandardHz,
          })
        : '',
)

function tick(ts: number): void {
    if (!running.value) return
    if (startAt < 0) startAt = ts
    if (lastFrame !== 0) {
        timestamps.push(ts)
        frameSeries.value = [...frameSeries.value, ts - lastFrame].slice(-80)
    }
    lastFrame = ts
    const elapsed = ts - startAt
    if (!reduced.value) {
        const span = 220
        barOffset.value = (elapsed / 20) % span
    }
    if (elapsed >= REFRESH_WINDOW_MS) {
        finish()
        return
    }
    rafId = requestAnimationFrame(tick)
}

function finish(): void {
    if (rafId !== null) cancelAnimationFrame(rafId)
    rafId = null
    running.value = false
    const intervals = frameIntervalsFromTimestamps(timestamps)
    const next = estimateRefreshRate(intervals)
    estimate.value = next
    emit('update:refresh', next)
    emit('update:jitter', next.frameJitterMs)
    emit('update:dropped', next.droppedFrames)
}

function start(): void {
    if (running.value) return
    timestamps.length = 0
    frameSeries.value = []
    estimate.value = null
    lastFrame = 0
    barOffset.value = 0
    running.value = true
    // Anchor on the rAF clock (not performance.now) so the 5 s budget is
    // measured in the same timeline as the timestamps we collect. The first
    // frame has no predecessor, so it only establishes the origin.
    startAt = -1
    rafId = requestAnimationFrame(tick)
}

onUnmounted(() => {
    if (rafId !== null) cancelAnimationFrame(rafId)
    rafId = null
    running.value = false
})

defineExpose({ estimate, start, finish, running, frameSeries, dropped })
</script>

<style scoped>
.panel {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
}

.panel__top {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    flex-wrap: wrap;
}

.panel__hint {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}

.gauges {
    display: flex;
    align-items: center;
    gap: var(--sp-5);
    flex-wrap: wrap;
}

.gauges__side {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
}

.gauges__row {
    display: flex;
    gap: var(--sp-2);
    flex-wrap: wrap;
}

.chip {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 var(--sp-2);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-xs);
    color: var(--color-text-2);
    font-size: var(--fs-2xs);
    font-weight: var(--fw-semibold);
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}

.chip--warn {
    color: var(--color-warning);
    background: var(--color-warning-soft);
    border-color: var(--color-warning-line);
}

.refresh__sr {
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

.motion__track {
    position: relative;
    height: 34px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface-2);
    overflow: hidden;
}

.motion__bar {
    position: absolute;
    top: 6px;
    bottom: 6px;
    left: 0;
    width: 48px;
    border-radius: var(--radius-xs);
    background: var(--color-accent);
    box-shadow: 0 0 0 4px var(--color-accent-soft);
}

@media (prefers-reduced-motion: reduce) {
    .motion__bar {
        transition: none;
    }
}
</style>