<template>
  <TestLayout
    test-id="vibration"
    :title="t('tests.vibration.title')"
    :details="details"
    :can-pass="canPass"
    :metrics="metrics"
  >
    <template #instructions>
      {{ t('tests.vibration.instructions') }}
    </template>

    <template #visual>
      <div v-if="!isSupported" class="stage">
        <KitEmptyState
          :icon="Vibrate"
          :title="t('tests.vibration.unsupportedTitle')"
          :body="t('tests.vibration.unsupportedMessage')"
          data-testid="vibration-unsupported"
        />
      </div>

      <div v-else class="stage stage--vibration">
        <p class="vibration__progress" data-testid="vibration-progress">
          {{ t('tests.vibration.progress', { count: state.confirmed.length, total: total }) }}
        </p>

        <div class="vibration__grid">
          <KitCard
            v-for="p in patterns"
            :key="p.id"
            padding="md"
            class="vibration__pattern"
            :class="{ 'vibration__pattern--felt': isConfirmed(p.id) }"
          >
            <KitButton
              variant="secondary"
              block
              class="vibration__play"
              :data-testid="`vibration-play-${p.id}`"
              @click="play(p)"
            >
              <template #leading>
                <Vibrate :size="16" />
              </template>
              {{ isPlaying(p.id) ? t('tests.vibration.playing') : t('tests.vibration.play') }}
            </KitButton>
            <p class="vibration__name">{{ t(`tests.vibration.patterns.${p.labelKey}`) }}</p>
            <KitButton
              v-if="wasPlayed(state, p.id)"
              variant="ghost"
              block
              class="vibration__confirm"
              :data-testid="`vibration-confirm-${p.id}`"
              @click="confirm(p.id)"
            >
              {{
                isConfirmed(p.id) ? t('tests.vibration.confirmed') : t('tests.vibration.confirm')
              }}
            </KitButton>
          </KitCard>
        </div>

        <KitCallout v-if="canPass" tone="success" data-testid="vibration-done">
          {{ t('tests.vibration.doneBody', { count: state.confirmed.length }) }}
        </KitCallout>
        <p
          v-else-if="lastPlayReturned === false"
          class="vibration__note"
          data-testid="vibration-no-effect"
        >
          {{ t('tests.vibration.noEffect') }}
        </p>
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
import { Vibrate } from 'lucide-vue-next'
import { suggest } from '@/core/results'
import {
  PATTERNS,
  REQUIRED_CONFIRMATIONS,
  canPassVibration,
  initialVibrationState,
  isVibrationSupported,
  reduceVibration,
  vibrationDetails,
  wasPlayed,
  type VibrationEvent,
  type VibrationPattern,
  type VibrationState,
} from './logic'
import type { Metric } from '@/core/types'

const { t } = useI18n()

const isSupported = isVibrationSupported()
const patterns = PATTERNS
const total = REQUIRED_CONFIRMATIONS

// The reducer owns the state; a shallow reactive wrapper is enough because the
// reducer always returns a new object. The copy matters: reactive() would
// otherwise wrap the shared initialVibrationState constant itself, so one
// mount's confirmations would leak into the next.
const state = reactive<VibrationState>({ ...initialVibrationState, confirmed: [] })
const playingId = ref<string | null>(null)
const lastPlayReturned = ref<boolean | null>(null)
let playTimer: number | null = null

const canPass = computed(() => canPassVibration(state))

const details = computed(() => vibrationDetails(state))

const metrics = computed<Metric[]>(() => [
  {
    key: 'confirmed',
    labelKey: 'tests.vibration.metrics.confirmed',
    value: state.confirmed.length,
    tone: canPass.value ? 'success' : 'neutral',
  },
  {
    key: 'required',
    labelKey: 'tests.vibration.metrics.required',
    value: total,
    tone: 'neutral',
  },
])

function dispatch(event: VibrationEvent): void {
  Object.assign(state, reduceVibration(state, event))
  syncSuggestion()
}

function syncSuggestion(): void {
  if (!isSupported) {
    suggest('vibration', null)
    return
  }
  suggest(
    'vibration',
    canPass.value
      ? { verdict: 'pass', reasonKey: 'tests.vibration.suggestOk' }
      : { verdict: 'fail', reasonKey: 'tests.vibration.suggestPending' },
  )
}

function isConfirmed(id: string): boolean {
  return state.confirmed.includes(id)
}

function isPlaying(id: string): boolean {
  return playingId.value === id
}

/** Longest pattern in ms, so the "Playing…" state lasts as long as the buzz. */
function patternLengthMs(p: VibrationPattern): number {
  if (typeof p.pattern === 'number') return p.pattern
  return p.pattern.reduce((a, b) => a + b, 0)
}

function play(p: VibrationPattern): void {
  if (!isSupported) return
  const ok = navigator.vibrate(p.pattern)
  lastPlayReturned.value = ok
  dispatch({ type: 'play', id: p.id, ok })
  playingId.value = p.id
  if (playTimer !== null) window.clearTimeout(playTimer)
  playTimer = window.setTimeout(() => {
    playingId.value = null
    playTimer = null
  }, patternLengthMs(p))
}

function confirm(id: string): void {
  dispatch({ type: 'confirm', id })
}

syncSuggestion()

onUnmounted(() => {
  if (playTimer !== null) {
    window.clearTimeout(playTimer)
    playTimer = null
  }
  // A pattern can run for seconds (SOS is ~2.9 s); leaving must stop the motor.
  if (isSupported) navigator.vibrate(0)
  suggest('vibration', null)
})
</script>

<style scoped>
.stage--vibration {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  /* The verdict dock is fixed at the bottom: nothing important behind it. */
  padding-bottom: var(--sp-12);
}

.vibration__progress {
  margin: 0;
  color: var(--color-text-2);
  font-size: var(--fs-sm);
}

.vibration__grid {
  display: grid;
  gap: var(--sp-3);
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.vibration__pattern {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
}

.vibration__pattern--felt {
  border-color: var(--color-success);
}

.vibration__play,
.vibration__confirm {
  min-block-size: 44px;
}

.vibration__name {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--color-text-2);
  text-align: center;
}

.vibration__note {
  margin: 0;
  color: var(--color-text-3);
  font-size: var(--fs-sm);
}

@media (max-width: 360px) {
  .vibration__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
