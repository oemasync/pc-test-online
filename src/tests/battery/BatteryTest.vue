<template>
  <TestLayout
    test-id="battery"
    :title="t('tests.battery.title')"
    :details="details"
    :can-pass="hasReading"
    :metrics="metrics"
  >
    <template #instructions>
      {{ t('tests.battery.instructions') }}
    </template>

    <template #visual>
      <div
        v-if="!isSupported"
        class="stage"
      >
        <KitEmptyState
          :icon="BatteryMedium"
          :title="t('tests.battery.unsupportedTitle')"
          :body="t('tests.battery.unsupportedMessage')"
          data-testid="battery-unsupported"
        />
      </div>

      <div
        v-else-if="loadError !== null"
        class="stage"
      >
        <!-- B1: a real API failure is distinct from "no battery", and it is not
             an alarm: neutral card, no danger tone, no red badge. -->
        <KitCard
          padding="lg"
          class="stage__note"
          data-testid="battery-load-error"
        >
          <div class="note">
            <h3 class="note__title">
              {{ t('tests.battery.loadErrorTitle') }}
            </h3>
            <p class="note__body">
              {{ t('tests.battery.loadError') }}
            </p>
            <p class="note__detail">
              {{ loadError }}
            </p>
            <div class="note__actions">
              <KitButton
                variant="primary"
                data-testid="load-error-skip"
                @click="onSkip"
              >
                {{ t('test.skipThis') }}
              </KitButton>
            </div>
          </div>
        </KitCard>
      </div>

      <div
        v-else-if="!hasReading"
        class="stage"
        data-testid="battery-no-battery"
      >
        <!-- B1: a desktop with no battery is the common case, not a fault, so
             this is a neutral empty state with the dock's Skip action. The
             test id sits on the wrapper: KitEmptyState has several root nodes
             and would drop an attribute passed to it. -->
        <KitEmptyState
          :icon="BatteryMedium"
          :title="t('tests.battery.noBatteryTitle')"
          :body="t('tests.battery.noBatteryBody')"
        >
          <template #actions>
            <KitButton
              variant="primary"
              data-testid="no-battery-skip"
              @click="onSkip"
            >
              <template #leading>
                <SkipForward :size="15" />
              </template>
              {{ t('test.skipThis') }}
            </KitButton>
          </template>
        </KitEmptyState>
      </div>

      <div
        v-else
        class="stage stage--battery"
      >
        <div class="battery">
          <svg
            class="battery__svg"
            viewBox="0 0 120 220"
            role="img"
            :aria-label="batteryAria"
          >
            <rect
              class="battery__body"
              x="8"
              y="8"
              width="104"
              height="196"
              rx="18"
            />
            <rect
              class="battery__cap"
              x="44"
              y="2"
              width="32"
              height="8"
              rx="3"
            />
            <rect
              class="battery__fill"
              :class="`battery__fill--${tone}`"
              x="16"
              :y="fillY"
              width="88"
              :height="fillH"
              rx="12"
            />
            <path
              v-if="charging"
              class="battery__bolt"
              d="M62 60 L44 112 H58 L52 158 L78 100 H62 Z"
            />
          </svg>
          <div class="battery__readout">
            <span
              class="battery__percent"
              :class="`battery__percent--${tone}`"
              data-testid="battery-level"
            >{{ levelPercent }}<span class="battery__pct">%</span></span>
            <KitBadge
              :tone="charging ? 'success' : 'neutral'"
              dot
            >
              {{ charging ? t('tests.battery.charging') : t('tests.battery.notCharging') }}
            </KitBadge>
          </div>
        </div>

        <div class="battery__side">
          <KitSparkline
            v-if="sparkValues.length >= 2"
            :values="sparkValues"
            :width="360"
            :height="96"
            tone="data-1"
            fill
            :min="0"
            :max="1"
            :label="t('tests.battery.sparklineLabel')"
            data-testid="battery-sparkline"
          />
          <!-- Fewer than two samples: a dashed flat line at the current level
               so the area is never blank while the rate settles. -->
          <svg
            v-else-if="hasReading"
            class="battery__baseline"
            :viewBox="`0 0 360 96`"
            width="360"
            height="96"
            role="img"
            :aria-label="t('tests.battery.sparklineLabel')"
            data-testid="battery-baseline"
          >
            <line
              x1="0"
              :y1="baselineY"
              x2="360"
              :y2="baselineY"
              stroke="var(--color-data-1)"
              stroke-width="1.5"
              stroke-dasharray="4 4"
            />
          </svg>
          <span class="battery__caption">{{ levelCaption }}</span>
          <span
            v-if="rate === null"
            class="battery__hint"
          >{{ t('tests.battery.measuring') }}</span>
        </div>
      </div>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import TestLayout from '@/ui/TestLayout.vue';
import KitBadge from '@/ui/kit/KitBadge.vue';
import KitButton from '@/ui/kit/KitButton.vue';
import KitCard from '@/ui/kit/KitCard.vue';
import KitEmptyState from '@/ui/kit/KitEmptyState.vue';
import KitSparkline from '@/ui/kit/KitSparkline.vue';
import { BatteryMedium, SkipForward } from 'lucide-vue-next';
import { skip, suggest } from '@/core/results';
import { useGuided } from '@/ui/shell/useGuided';
import { useModuleStates } from '@/ui/shell/useModuleStates';
import { useRouter } from 'vue-router';
import {
  computeRatePerSecond,
  estimateEtaSeconds,
  toNullableSeconds,
  levelToPercent,
  pruneSamples,
  levelTone,
  formatDuration,
  ratePercentPerHour,
  fillHeight,
  type BatteryReading,
  type BatterySample,
} from './logic';
import type { Metric } from '@/core/types';

// The DOM lib in this TS version has no getBattery, so the receiver is typed
// here. The call stays a property access on navigator, which is what keeps it
// bound (a detached reference throws "Illegal invocation").
type BatteryNavigator = Navigator & { getBattery: () => Promise<BatteryManagerLike> };

interface BatteryManagerLike {
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
  level: number;
  addEventListener: (type: string, cb: () => void) => void;
  removeEventListener: (type: string, cb: () => void) => void;
}

const { t, locale } = useI18n();

const isSupported = 'getBattery' in navigator;

const battery = ref<BatteryManagerLike | null>(null);
const level = ref(0);
const charging = ref(false);
const chargingTime = ref<number | null>(null);
const dischargingTime = ref<number | null>(null);
const samples = ref<BatterySample[]>([]);
const hasReading = ref(false);
// null = no failure; a string = the message of the error the API threw, kept
// apart from "no battery" so the two states never share copy or tone.
const loadError = ref<string | null>(null);
const guided = useGuided();
const router = useRouter();
const { nextUp } = useModuleStates();
let disposed = false;
// Both refs, not plain `let`s. `stableSince` is when the battery first read
// steady; `stableEnough` is the window having elapsed. A plain `let` (and a
// computed reading `Date.now()`, which is not reactive) meant nothing
// invalidated when the window closed, so the pass suggestion never fired.
const stableSince = ref<number | null>(null);
const stableEnough = ref(false);

const WINDOW_MS = 120_000;
const STABLE_MS = 10_000;
const BATTERY_H = 196;
const FILL_INSET = 8;

const levelPercent = computed(() => levelToPercent(level.value));
const tone = computed(() => levelTone(levelPercent.value));

const reading = computed<BatteryReading>(() => ({
  level: level.value,
  charging: charging.value,
  chargingTime: chargingTime.value,
  dischargingTime: dischargingTime.value,
}));

const rate = computed(() => {
  const now = samples.value.length
    ? samples.value[samples.value.length - 1]!.timestamp
    : Date.now();
  const windowed = pruneSamples(samples.value, now, WINDOW_MS);
  return computeRatePerSecond(windowed);
});

const eta = computed(() => estimateEtaSeconds(reading.value, rate.value));

const fillH = computed(() => fillHeight(level.value, BATTERY_H - FILL_INSET * 2));
const fillY = computed(() => BATTERY_H - FILL_INSET - fillH.value);

const sparkValues = computed(() => samples.value.map((s) => s.level));

// The dashed baseline sits at the current level, on the same 0..1 domain the
// sparkline uses, so the chart area is never blank before two samples exist.
const baselineY = computed(() => 96 - levelPercent.value * 0.96);

const chargingTimeText = computed(
  () => formatDuration(chargingTime.value, locale.value) ?? t('tests.battery.unknown'),
);
const dischargingTimeText = computed(
  () => formatDuration(dischargingTime.value, locale.value) ?? t('tests.battery.unknown'),
);
const rateText = computed(() => {
  const pctHour = ratePercentPerHour(rate.value);
  if (pctHour === null) return t('tests.battery.measuring');
  const sign = pctHour > 0 ? '+' : '';
  const n = new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(pctHour);
  return `${sign}${n} %/h`;
});
const levelCaption = computed(() =>
  t('tests.battery.levelCaption', { minutes: Math.max(1, Math.round(WINDOW_MS / 60_000)) }),
);

const batteryAria = computed(
  () =>
    `${t('tests.battery.levelLabel')} ${levelPercent.value}%, ${
      charging.value ? t('tests.battery.charging') : t('tests.battery.notCharging')
    }`,
);

const metrics = computed<Metric[]>(() => [
  {
    key: 'level',
    labelKey: 'tests.battery.metrics.level',
    value: hasReading.value ? levelPercent.value : null,
    unit: hasReading.value ? '%' : undefined,
    tone: hasReading.value ? tone.value : 'neutral',
  },
  {
    key: 'charging',
    labelKey: 'tests.battery.metrics.charging',
    value: hasReading.value ? charging.value : null,
    tone: hasReading.value ? (charging.value ? 'success' : 'neutral') : 'neutral',
  },
  {
    key: 'timeToFull',
    labelKey: 'tests.battery.metrics.timeToFull',
    value: hasReading.value ? (chargingTimeText.value || null) : null,
    tone: 'neutral',
  },
  {
    key: 'timeToEmpty',
    labelKey: 'tests.battery.metrics.timeToEmpty',
    value: hasReading.value ? (dischargingTimeText.value || null) : null,
    tone: 'neutral',
  },
  {
    key: 'drainRate',
    labelKey: 'tests.battery.metrics.drainRate',
    value: rate.value === null ? null : rateText.value,
    tone: rate.value === null ? 'neutral' : charging.value ? 'success' : 'info',
  },
]);

const details = computed<Record<string, string | number | boolean>>(() => ({
  supported: isSupported,
  levelPercent: levelPercent.value,
  charging: charging.value,
  // R6: -1, not Infinity. Infinity serialises to null in JSON, so the key
  // silently vanished from the published details; -1 is the same "unknown"
  // sentinel etaSeconds already uses.
  chargingTimeSeconds: chargingTime.value ?? -1,
  dischargingTimeSeconds: dischargingTime.value ?? -1,
  ratePerSecond: rate.value ?? 0,
  etaSeconds: eta.value ?? -1,
  sampleCount: samples.value.length,
}));

function syncFromBattery(b: BatteryManagerLike): void {
  level.value = b.level;
  charging.value = b.charging;
  chargingTime.value = toNullableSeconds(b.chargingTime);
  dischargingTime.value = toNullableSeconds(b.dischargingTime);
  samples.value = [...samples.value, { level: b.level, timestamp: Date.now() }].slice(-600);
  hasReading.value = true;
  // A measurable rate means the level is moving again: the window restarts.
  if (rate.value !== null) {
    stableSince.value = null;
    stableEnough.value = false;
  }
}

let onChange: (() => void) | null = null;
let stableTimer: number | null = null;

/**
 * Start the stability window. The stamp is taken when the battery first reads
 * steady (a level with no measurable rate yet), not when a timer fires STABLE_MS
 * later: stamping on the timer restarted the window every time it elapsed, so
 * `Date.now() - stableSince` could never reach STABLE_MS and the pass
 * suggestion never fired. The timer only re-evaluates once the window is over.
 */
function armStableCheck(): void {
  if (stableSince.value === null && hasReading.value && rate.value === null) {
    stableSince.value = Date.now();
  }
  if (stableTimer !== null) return;
  stableTimer = window.setTimeout(() => {
    stableTimer = null;
    // The timer is the only thing that can observe the clock passing, so it
    // flips the flag; a computed over `Date.now()` would never re-evaluate.
    stableEnough.value =
      stableSince.value !== null && Date.now() - stableSince.value >= STABLE_MS;
    armStableCheck();
  }, STABLE_MS);
}

onMounted(async () => {
  if (!isSupported) return;
  disposed = false;
  try {
    // BUG: getBattery must stay bound to navigator. Detaching it (const g =
    // navigator.getBattery; g()) throws "Illegal invocation" in Chromium, so
    // the page reported a reading failure on a browser whose battery API works.
    const b = await (navigator as BatteryNavigator).getBattery();
    if (disposed) return;
    battery.value = b;
    syncFromBattery(b);
    onChange = () => syncFromBattery(b);
    b.addEventListener('levelchange', onChange);
    b.addEventListener('chargingchange', onChange);
    b.addEventListener('chargingtimechange', onChange);
    b.addEventListener('dischargingtimechange', onChange);
    armStableCheck();
  } catch (err) {
    if (disposed) return;
    // B1: a rejection is the normal desktop case — the browser has no battery
    // to report — so it lands in the neutral "no battery detected" empty state
    // (hasReading stays false). Only a TypeError means the API itself is
    // misbehaving, and that gets its own neutral card.
    if (err instanceof TypeError) {
      loadError.value = err.message;
    }
  }
});

onUnmounted(() => {
  disposed = true;
  if (stableTimer !== null) {
    clearTimeout(stableTimer);
    stableTimer = null;
  }
  if (battery.value && onChange) {
    battery.value.removeEventListener('levelchange', onChange);
    battery.value.removeEventListener('chargingchange', onChange);
    battery.value.removeEventListener('chargingtimechange', onChange);
    battery.value.removeEventListener('dischargingtimechange', onChange);
  }
  battery.value = null;
  suggest('battery', null);
});

// The empty state's Skip is the same action the dock's Skip performs: record the
// skip, then follow the guided route when one is running.
function onSkip(): void {
  skip('battery', details.value);
  if (!guided.guided.value) return;
  window.setTimeout(() => {
    const next = nextUp('battery');
    void router.push(next ? `/test/${next.id}` : '/report');
  }, 700);
}

watch(
  [hasReading, stableEnough, rate],
  () => {
    if (stableEnough.value) {
      suggest('battery', { verdict: 'pass', reasonKey: 'tests.battery.suggestOk' });
    } else {
      // No suggestion while the readings are still settling: a suggestion is
      // an offer to conclude, and there is no verdict to conclude yet.
      suggest('battery', null);
    }
  },
  { immediate: true },
);
</script>

<style scoped>
.stage {
  min-height: 220px;
  display: grid;
  place-items: center;
}
.stage__note {
  width: 100%;
  max-width: 60ch;
}
.note {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
}
.note__title {
  font-size: var(--fs-lg);
  font-weight: var(--fw-semibold);
  color: var(--color-text);
}
.note__body {
  font-size: var(--fs-sm);
  line-height: var(--lh-normal);
  color: var(--color-text-2);
}
.note__detail {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
  overflow-wrap: anywhere;
}
.note__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  margin-top: var(--sp-2);
}
.stage--battery {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--sp-6);
  align-items: center;
  justify-items: center;
  padding: var(--sp-4) 0;
}
.battery {
  display: flex;
  align-items: center;
  gap: var(--sp-5);
}
.battery__svg {
  width: 120px;
  height: 220px;
  overflow: visible;
}
.battery__body {
  fill: var(--color-surface-2);
  stroke: var(--color-border-strong);
  stroke-width: 1.5;
}
.battery__cap {
  fill: var(--color-border-strong);
}
.battery__fill {
  transition: y var(--dur-2) var(--ease-out), height var(--dur-2) var(--ease-out);
}
.battery__fill--success {
  fill: var(--color-success);
}
.battery__fill--warning {
  fill: var(--color-warning);
}
.battery__fill--danger {
  fill: var(--color-danger);
}
.battery__bolt {
  fill: var(--color-on-accent);
  opacity: 0.92;
}
.battery__readout {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--sp-2);
}
.battery__percent {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-4xl);
  font-weight: var(--fw-semibold);
  letter-spacing: -0.04em;
  line-height: 1;
}
.battery__percent--success {
  color: var(--color-success);
}
.battery__percent--warning {
  color: var(--color-warning);
}
.battery__percent--danger {
  color: var(--color-danger);
}
.battery__pct {
  font-size: var(--fs-lg);
  color: var(--color-text-3);
  margin-left: 2px;
}
.battery__side {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  min-width: 0;
  width: 100%;
  max-width: 360px;
}
.battery__caption {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
}
.battery__hint {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.readouts {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  margin: 0;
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
  text-align: right;
  overflow-wrap: anywhere;
}

@media (max-width: 720px) {
  .stage--battery {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--sp-4);
  }
}
</style>