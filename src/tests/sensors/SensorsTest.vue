<template>
  <TestLayout
    test-id="sensors"
    :title="t('tests.sensors.title')"
    :details="details"
    :can-pass="canPass"
    :metrics="metrics"
    :live="started && !noSensors"
  >
    <template #instructions>
      {{ t('tests.sensors.instructions') }}
    </template>

    <template #visual>
      <div class="play">
        <!-- S1: the ask, only where the browser requires one (iOS). -->
        <div
          v-if="!started && permission !== 'denied' && needsPermission"
          class="gate"
          data-testid="motion-gate"
        >
          <span class="gate__icon" aria-hidden="true"><Move3d :size="34" /></span>
          <p class="gate__body">{{ t('tests.sensors.gateBody') }}</p>
          <KitButton
            variant="primary"
            size="lg"
            block
            data-testid="allow-motion"
            :disabled="asking"
            @click="onAllow"
          >
            <template #leading>
              <ShieldQuestion :size="18" />
            </template>
            {{ t('tests.sensors.allowMotion') }}
          </KitButton>
        </div>

        <!-- S1: a denial is a dead end with a way out, never a silent stage. -->
        <KitCallout
          v-else-if="permission === 'denied'"
          tone="warning"
          assertive
          :title="t('tests.sensors.deniedTitle')"
          data-testid="motion-denied"
        >
          {{ t('tests.sensors.deniedBody') }}
          <template #actions>
            <KitButton variant="secondary" size="sm" data-testid="denied-retry" @click="onAllow">
              {{ t('tests.sensors.tryAgain') }}
            </KitButton>
          </template>
        </KitCallout>

        <template v-else>
          <p class="play__prompt" data-testid="motion-prompt" aria-live="polite">
            {{ t(promptKey) }}
          </p>

          <!-- Item 3: no readings at all is a stated outcome, not a wait. -->
          <KitCallout
            v-if="noSensors"
            tone="neutral"
            :title="t('tests.sensors.noSensors')"
            data-testid="no-sensors"
          >
            {{ t('tests.sensors.noSensorsBody') }}
            <template #actions>
              <KitButton variant="secondary" size="sm" data-testid="skip-sensors" @click="onSkip">
                {{ t('tests.sensors.skipThisTest') }}
              </KitButton>
            </template>
          </KitCallout>

          <template v-else>
            <div class="play__row">
              <p v-if="tiltAvailable" class="play__hint">{{ t('tests.sensors.tiltHint') }}</p>
              <KitButton
                v-if="tiltAvailable"
                variant="ghost"
                size="sm"
                data-testid="recentre"
                @click="recentre"
              >
                {{ t('tests.sensors.recentre') }}
              </KitButton>
            </div>

            <!-- S2: the tray. The ball rolls with the tilt; five targets light. -->
            <div
              v-if="tiltAvailable"
              class="tray"
              data-testid="tilt-tray"
              role="img"
              :aria-label="trayAria"
            >
              <span
                v-for="(target, i) in targets"
                :key="target.key"
                class="tray__target"
                :class="{ 'tray__target--lit': tray.hit[i] }"
                :style="{ left: pct(target.x), top: pct(target.y) }"
                :data-testid="`target-${target.key}`"
              />
              <span
                class="tray__ball"
                data-testid="tray-ball"
                :style="{ left: pct(tray.position.x), top: pct(tray.position.y) }"
              />
            </div>

            <!-- S2: the gyroscope spin. -->
            <div v-if="spinAvailable" class="spin">
              <KitRing :progress="spinFraction" :size="112" :label="t('tests.sensors.spinLabel')">
                <span class="spin__value">{{ Math.round(spinFraction * 100) }}%</span>
              </KitRing>
              <span class="spin__caption">{{ t('tests.sensors.spinLabel') }}</span>
            </div>

            <!-- S3: the compass, only from an absolute source. -->
            <div v-if="compassAvailable" class="compass">
              <span class="compass__face" role="img" :aria-label="compassAria">
                <span
                  class="compass__needle"
                  :style="{ transform: `rotate(${heading ?? 0}deg)` }"
                />
              </span>
              <span class="compass__value" data-testid="compass-heading">
                {{ heading === null ? '—' : `${Math.round(heading)}°` }}
              </span>
              <span v-if="compassMoved" class="readout__ok" data-testid="compass-moved">
                {{ t('tests.sensors.compassMoved') }}
              </span>
            </div>

            <!-- S3: the rotation step. Optional: it never blocks the pass. -->
            <p v-if="screenType" class="readout" data-testid="screen-orientation">
              {{ t('tests.sensors.screenOrientation') }}: {{ screenType }}
              <span v-if="rotationDone" class="readout__ok" data-testid="rotation-done">{{
                t('tests.sensors.rotationDone')
              }}</span>
            </p>

            <!-- S3: optional readouts. Hidden when the API is absent, never failed. -->
            <dl v-if="hasOptionalReadouts" class="readouts">
              <div v-if="magnetometer !== null" class="readouts__row">
                <dt>{{ t('tests.sensors.magnetometer') }}</dt>
                <dd data-testid="magnetometer-value">{{ magnetometer.toFixed(1) }} µT</dd>
              </div>
              <div v-if="ambientLux !== null" class="readouts__row">
                <dt>{{ t('tests.sensors.ambientLight') }}</dt>
                <dd data-testid="ambient-light-value">{{ Math.round(ambientLux) }} lx</dd>
              </div>
            </dl>
          </template>
        </template>
      </div>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import TestLayout from '@/ui/TestLayout.vue'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import KitRing from '@/ui/kit/KitRing.vue'
import { Move3d, ShieldQuestion } from 'lucide-vue-next'
import { suggest, skip } from '@/core/results'
import { TRAY_TARGETS } from './logic'
import { useMotionPlay } from './useMotionPlay'
import type { Metric } from '@/core/types'

const { t } = useI18n()

const {
  permission,
  asking,
  needsPermission,
  started,
  requestPermission,
  start: begin,
  attach,
  recentre,
  tray,
  tiltAvailable,
  tiltDone,
  targetsLit,
  spinAvailable,
  spinFraction,
  spinComplete,
  heading,
  compassAvailable,
  compassMoved,
  noSensors,
  magnetometer,
  ambientLux,
  permissionAsked,
  screenType,
  rotationDone,
  canPass,
  promptKey,
} = useMotionPlay()

const targets = TRAY_TARGETS

/** Map a -1..1 tray coordinate to a 0..100% CSS offset. */
function pct(v: number): string {
  return `${((v + 1) / 2) * 100}%`
}

const hasOptionalReadouts = computed(() => magnetometer.value !== null || ambientLux.value !== null)

const trayAria = computed(() =>
  t('tests.sensors.trayAria', { lit: targetsLit.value, total: targets.length }),
)

const compassAria = computed(() =>
  heading.value === null
    ? t('tests.sensors.compassAriaEmpty')
    : t('tests.sensors.compassAria', { deg: Math.round(heading.value) }),
)

const details = computed<Record<string, string | number | boolean>>(() => ({
  tilt: tiltAvailable.value,
  targetsLit: targetsLit.value,
  tiltDone: tiltDone.value,
  spin: spinAvailable.value,
  spinDeg: Math.round(spinFraction.value * 100),
  spinDone: spinComplete.value,
  compass: compassAvailable.value,
  compassMoved: compassMoved.value,
  heading: heading.value === null ? -1 : Math.round(heading.value),
  magnetometer: magnetometer.value ?? -1,
  ambientLux: ambientLux.value ?? -1,
  screenOrientation: screenType.value,
  rotationDone: rotationDone.value,
  noSensors: noSensors.value,
  permission: permission.value,
}))

const metrics = computed<Metric[]>(() => [
  {
    key: 'targetsLit',
    labelKey: 'tests.sensors.metrics.targetsLit',
    value: `${targetsLit.value}/${targets.length}`,
    tone: tiltDone.value ? 'success' : 'neutral',
  },
  {
    key: 'spin',
    labelKey: 'tests.sensors.metrics.spin',
    value: spinAvailable.value ? Math.round(spinFraction.value * 100) : null,
    unit: spinAvailable.value ? '%' : undefined,
    tone: spinComplete.value ? 'success' : 'neutral',
  },
  {
    key: 'heading',
    labelKey: 'tests.sensors.metrics.heading',
    value: heading.value === null ? null : Math.round(heading.value),
    unit: heading.value === null ? undefined : '°',
    tone: 'neutral',
  },
])

async function onAllow(): Promise<void> {
  await requestPermission()
  // A refusal (or a thrown ask) leaves the gate up with its instructions; the
  // play only begins on a grant, so a denied tap never arms the live state.
  if (permission.value === 'denied') return
  begin()
}

/** A device with no sensors is recorded as skipped, never as a failure. */
function onSkip(): void {
  skip('sensors')
}

// A verdict exists only when the play proves something. A device that can do
// neither offers nothing and is skipped instead.
watch(
  [started, permission, canPass, needsPermission, permissionAsked],
  () => {
    if (
      !started.value ||
      permission.value === 'denied' ||
      (needsPermission.value && !permissionAsked.value) ||
      !canPass.value
    ) {
      suggest('sensors', null)
      return
    }
    suggest('sensors', { verdict: 'pass', reasonKey: 'tests.sensors.suggestMotionOk' })
  },
  { immediate: true },
)

onMounted(() => {
  // Nothing is requested on load. Where the browser needs a permission the
  // gate is the only entry point; everywhere else the play starts at once, so
  // an Android or desktop user is never left waiting on a tap.
  attach()
  // A gate browser waits for its tap; a non-gate browser begins at once.
  if (!needsPermission.value) begin()
})
</script>

<style scoped>
.play {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-5);
  padding-bottom: var(--sp-8);
  min-width: 0;
}

/* ---------- S1: the permission gate ---------- */
.gate {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-4);
  padding: var(--sp-6) var(--sp-4);
  text-align: center;
  max-width: 30ch;
}
.gate__icon {
  color: var(--color-accent);
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: var(--color-accent-soft);
}
.gate__body {
  margin: 0;
  font-size: var(--fs-md);
  color: var(--color-text-2);
}

.play__prompt {
  margin: 0;
  font-size: var(--fs-lg);
  font-weight: var(--fw-semibold);
  color: var(--color-text);
  text-align: center;
  text-wrap: balance;
}

.play__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--sp-3);
  width: 100%;
}
.play__hint {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--color-text-2);
  text-align: center;
}

/* ---------- S2: the tray ---------- */
.tray {
  position: relative;
  width: min(78vw, 320px);
  aspect-ratio: 1;
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface-2);
  box-shadow: inset 0 0 0 6px var(--color-surface-1);
}
.tray__target {
  position: absolute;
  width: 44px;
  height: 44px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  border: 1px dashed var(--color-border-strong);
}
.tray__target--lit {
  border-style: solid;
  border-color: var(--color-success);
  background: color-mix(in srgb, var(--color-success) 22%, transparent);
}
.tray__ball {
  position: absolute;
  width: 26px;
  height: 26px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: var(--color-accent);
  box-shadow: 0 0 0 4px var(--color-accent-soft);
  transition:
    left var(--dur-1) linear,
    top var(--dur-1) linear;
}

/* ---------- S2: the spin ---------- */
.spin {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-2);
}
.spin__value {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-lg);
  color: var(--color-text);
}
.spin__caption {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}

/* ---------- S3: the compass ---------- */
.compass {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
}
.compass__face {
  position: relative;
  width: 96px;
  height: 96px;
  border-radius: 50%;
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface-2);
}
.compass__needle {
  position: absolute;
  inset: 12px;
  border-radius: 50%;
  background: linear-gradient(to bottom, var(--color-danger) 0 50%, var(--color-text-3) 50% 100%);
  transition: transform var(--dur-1) linear;
}
.compass__value {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-xl);
  color: var(--color-text);
}

.readout {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--color-text-2);
  text-align: center;
}
.readout__ok {
  color: var(--color-success);
}

.readouts {
  display: grid;
  gap: var(--sp-1-5);
  margin: 0;
  width: 100%;
  max-width: 32ch;
}
.readouts__row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-3);
}
.readouts dt {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.readouts dd {
  margin: 0;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-sm);
  color: var(--color-text);
}

@media (prefers-reduced-motion: reduce) {
  .tray__ball,
  .compass__needle {
    transition: none;
  }
}
</style>
