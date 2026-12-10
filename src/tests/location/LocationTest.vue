<template>
  <TestLayout
    test-id="location"
    :title="t('tests.location.title')"
    :details="details"
    :can-pass="canPass"
    :metrics="metrics"
  >
    <template #instructions>
      {{ t('tests.location.instructions') }}
    </template>

    <template #visual>
      <div v-if="!isSupported" class="stage">
        <KitEmptyState
          :icon="MapPin"
          :title="t('tests.location.unsupportedTitle')"
          :body="t('tests.location.unsupportedMessage')"
          data-testid="location-unsupported"
        />
      </div>

      <div v-else class="stage stage--location">
        <p class="location__privacy" data-testid="location-privacy">
          <strong>{{ t('tests.location.privacyTitle') }}</strong>
          {{ t('tests.location.privacyBody') }}
        </p>

        <div class="location__dial" data-testid="location-dial">
          <div
            class="location__circle"
            :style="circleStyle"
            data-testid="location-accuracy-circle"
          ></div>
          <div class="location__dot" aria-hidden="true"></div>
        </div>

        <KitButton
          v-if="
            state.phase === 'idle' ||
            state.phase === 'denied' ||
            state.phase === 'timeout' ||
            state.phase === 'unavailable'
          "
          variant="primary"
          block
          data-testid="location-allow"
          @click="start"
        >
          <template #leading>
            <MapPin :size="16" />
          </template>
          {{ state.phase === 'idle' ? t('tests.location.allow') : t('tests.location.retry') }}
        </KitButton>
        <p v-if="state.phase === 'idle'" class="location__hint" data-testid="location-hint">
          {{ t('tests.location.allowHint') }}
        </p>

        <KitCallout v-if="state.phase === 'denied'" tone="warning" data-testid="location-denied">
          <strong>{{ t('tests.location.deniedTitle') }}</strong>
          {{ t('tests.location.deniedBody') }}
        </KitCallout>
        <KitCallout
          v-else-if="state.phase === 'unavailable'"
          tone="warning"
          data-testid="location-unavailable"
        >
          <strong>{{ t('tests.location.unavailableTitle') }}</strong>
          {{ t('tests.location.unavailableBody') }}
        </KitCallout>
        <KitCallout
          v-else-if="state.phase === 'timeout'"
          tone="warning"
          data-testid="location-timeout"
        >
          <strong>{{ t('tests.location.timeoutTitle') }}</strong>
          {{ t('tests.location.timeoutBody') }}
        </KitCallout>
        <KitCallout v-else-if="state.phase === 'done'" tone="success" data-testid="location-done">
          <strong>{{ t('tests.location.doneTitle') }}</strong>
          {{ t('tests.location.doneBody', { accuracy: accuracyText, firstFix: firstFixText }) }}
        </KitCallout>
        <div
          v-else-if="state.phase === 'locating'"
          class="location__searching"
          data-testid="location-searching"
        >
          <p class="location__searching-line">
            {{ t('tests.location.locating') }}
            <span class="location__hold">{{ t('tests.location.holdStill') }}</span>
          </p>
          <!-- The 60 s budget, so "still looking" is a quantity and not a wait. -->
          <div
            class="location__bar"
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(progress * 100)"
            data-testid="location-progress"
          >
            <div class="location__bar-fill" :style="{ inlineSize: `${progress * 100}%` }"></div>
          </div>
          <p class="location__searching-time" data-testid="location-searching-time">
            {{ t('tests.location.searching', { seconds: elapsedSeconds }) }}
          </p>
        </div>

        <KitCard v-if="coords" padding="sm" data-testid="location-coordinates">
          <p class="location__label">{{ t('tests.location.coordinates') }}</p>
          <p class="location__value">{{ coords.lat.toFixed(3) }}, {{ coords.lon.toFixed(3) }}</p>
        </KitCard>

        <div v-if="state.fix" class="location__readout" data-testid="location-readout">
          <div>
            <p class="location__label">{{ t('tests.location.accuracy') }}</p>
            <p class="location__value">{{ accuracyText }}</p>
          </div>
          <div>
            <p class="location__label">{{ t('tests.location.firstFix') }}</p>
            <p class="location__value">{{ firstFixText }}</p>
          </div>
        </div>

        <div v-if="moving" class="location__readout" data-testid="location-motion">
          <div>
            <p class="location__label">{{ t('tests.location.speed') }}</p>
            <p class="location__value">{{ speedText }}</p>
          </div>
          <div>
            <p class="location__label">{{ t('tests.location.heading') }}</p>
            <p class="location__value">{{ headingText }}</p>
          </div>
          <p class="location__motion-state" data-testid="location-motion-state">
            {{ moving ? t('tests.location.moving') : t('tests.location.still') }}
          </p>
        </div>
      </div>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onUnmounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import TestLayout from '@/ui/TestLayout.vue'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import KitCard from '@/ui/kit/KitCard.vue'
import KitEmptyState from '@/ui/kit/KitEmptyState.vue'
import { MapPin } from 'lucide-vue-next'
import { suggest } from '@/core/results'
import {
  accuracyCircleRadius,
  ACCURACY_TARGET_M,
  canPassLocation,
  displayCoordinates,
  formatAccuracy,
  formatFirstFix,
  initialLocationState,
  isLocationSupported,
  LIVE_VIEW_MS,
  locationDetails,
  locationProgress,
  reduceLocation,
  type Fix,
  type LocationEvent,
  type LocationState,
} from './logic'
import type { Metric } from '@/core/types'

const { t, locale } = useI18n()

const isSupported = isLocationSupported()

const state = reactive<LocationState>({ ...initialLocationState, fix: null })
const now = ref(Date.now())
let watchId: number | null = null
let tick: number | null = null
let liveTimer: number | null = null

const canPass = computed(() => canPassLocation(state))
const coords = computed(() => displayCoordinates(state.fix))
// The formatters default to English, so pass the active locale: a Spanish UI
// must not show an English decimal separator ("1.2 s").
const accuracyText = computed(() => formatAccuracy(state.fix?.accuracy ?? null, locale.value))
const firstFixText = computed(() => formatFirstFix(state.firstFixMs, locale.value))

const speed = computed(() => state.fix?.speed ?? null)
const heading = computed(() => state.fix?.heading ?? null)
// A still phone reports heading = null/NaN, so both must be real before the
// motion readout appears — otherwise it reads "NaN°".
const moving = computed(
  () =>
    speed.value !== null &&
    speed.value > 0.5 &&
    heading.value !== null &&
    Number.isFinite(heading.value),
)
const speedText = computed(() =>
  speed.value === null || !Number.isFinite(speed.value) ? '—' : `${speed.value.toFixed(1)} m/s`,
)
const headingText = computed(() =>
  heading.value === null || !Number.isFinite(heading.value) ? '—' : `${Math.round(heading.value)}°`,
)

const circleStyle = computed(() => {
  const r = accuracyCircleRadius(state.fix?.accuracy ?? null)
  return { width: `${r * 2}px`, height: `${r * 2}px` }
})

const progress = computed(() => locationProgress(state, now.value))
const elapsedSeconds = computed(() =>
  state.startedAt === null ? 0 : Math.max(0, Math.round((now.value - state.startedAt) / 1000)),
)

const details = computed(() => locationDetails(state))

const metrics = computed<Metric[]>(() => [
  {
    key: 'accuracy',
    labelKey: 'tests.location.metrics.accuracy',
    value: state.fix ? Math.round(state.fix.accuracy) : null,
    tone: state.fix && state.fix.accuracy <= ACCURACY_TARGET_M ? 'success' : 'neutral',
  },
  {
    key: 'firstFix',
    labelKey: 'tests.location.metrics.firstFix',
    value: state.firstFixMs === null ? null : Math.round(state.firstFixMs / 100) / 10,
    tone: 'neutral',
  },
  {
    key: 'highAccuracy',
    labelKey: 'tests.location.metrics.highAccuracy',
    value: state.highAccuracy,
    tone: state.highAccuracy ? 'success' : 'neutral',
  },
])

function dispatch(event: LocationEvent): void {
  Object.assign(state, reduceLocation(state, event))
  syncSuggestion()
}

function syncSuggestion(): void {
  if (!isSupported) {
    suggest('location', null)
    return
  }
  suggest(
    'location',
    canPass.value
      ? { verdict: 'pass', reasonKey: 'tests.location.suggestOk' }
      : { verdict: 'fail', reasonKey: 'tests.location.suggestPending' },
  )
}

function stop(): void {
  if (watchId !== null && isSupported) {
    navigator.geolocation.clearWatch(watchId)
    watchId = null
  }
  if (tick !== null) {
    window.clearInterval(tick)
    tick = null
  }
  if (liveTimer !== null) {
    window.clearTimeout(liveTimer)
    liveTimer = null
  }
}

function onFix(fix: Fix): void {
  dispatch({ type: 'fix', fix, now: Date.now() })
  if (state.phase !== 'done') return
  // The pass is earned, but the watch stays live for the live view: the accuracy
  // circle, speed and heading keep updating, then it is cleared.
  if (liveTimer === null) {
    liveTimer = window.setTimeout(() => {
      liveTimer = null
      stop()
    }, LIVE_VIEW_MS)
  }
}

function start(): void {
  if (!isSupported) return
  stop()
  dispatch({ type: 'start', now: Date.now() })

  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      onFix({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        altitude: pos.coords.altitude,
        speed: pos.coords.speed,
        heading: pos.coords.heading,
        timestamp: pos.timestamp,
      })
    },
    (err) => {
      stop()
      // 1 = PERMISSION_DENIED, 3 = TIMEOUT. Anything else is "no position".
      if (err.code === 1) dispatch({ type: 'denied' })
      else if (err.code === 3) dispatch({ type: 'timeout' })
      else dispatch({ type: 'unavailable' })
    },
    { enableHighAccuracy: true, timeout: 60_000, maximumAge: 0 },
  )

  // The dial and the "still looking" line need a clock, and the deadline has to
  // be enforced even if the browser never calls back.
  tick = window.setInterval(() => {
    now.value = Date.now()
    if (state.phase === 'locating' && progress.value >= 1) {
      stop()
      dispatch({ type: 'timeout' })
    }
  }, 500)
}

syncSuggestion()

onUnmounted(() => {
  stop()
  suggest('location', null)
})
</script>

<style scoped>
.stage--location {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  /* The verdict dock is fixed at the bottom: nothing important behind it. */
  padding-bottom: var(--sp-12);
}

.location__privacy {
  margin: 0;
  color: var(--color-text-3);
  font-size: var(--fs-sm);
  line-height: 1.45;
}

.location__dial {
  position: relative;
  display: grid;
  place-items: center;
  block-size: 260px;
}

.location__circle {
  border: 1px solid var(--color-border-strong);
  border-radius: 50%;
  background: var(--color-surface-2);
  opacity: 0.55;
  transition:
    inline-size 0.6s ease,
    block-size 0.6s ease;
}

.location__dot {
  position: absolute;
  inline-size: 10px;
  block-size: 10px;
  border-radius: 50%;
  background: var(--color-accent);
}

.location__hint {
  margin: 0;
  color: var(--color-text-3);
  font-size: var(--fs-sm);
  text-align: center;
}

.location__searching {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  margin: 0;
  text-align: center;
}

.location__searching-line {
  margin: 0;
  color: var(--color-text-3);
  font-size: var(--fs-sm);
}

.location__searching-time {
  margin: 0;
  color: var(--color-text-2);
  font-size: var(--fs-sm);
  font-variant-numeric: tabular-nums;
}

.location__bar {
  block-size: 6px;
  border-radius: 999px;
  background: var(--color-surface-2);
  overflow: hidden;
}

.location__bar-fill {
  block-size: 100%;
  border-radius: 999px;
  background: var(--color-accent);
  transition: inline-size 0.5s linear;
}

.location__hold {
  display: block;
  color: var(--color-text-2);
  font-weight: 600;
}

.location__label {
  margin: 0;
  color: var(--color-text-3);
  font-size: var(--fs-xs);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.location__value {
  margin: 0;
  font-size: var(--fs-lg);
  font-variant-numeric: tabular-nums;
}

.location__readout {
  display: grid;
  gap: var(--sp-2);
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
</style>
