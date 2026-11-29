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
        v-else-if="loadError"
        class="stage"
      >
        <KitCallout
          tone="danger"
          :title="t('tests.battery.loadErrorTitle')"
          data-testid="battery-unsupported"
        >
          {{ t('tests.battery.loadError') }}
        </KitCallout>
      </div>

      <div
        v-else-if="!hasReading"
        class="stage"
      >
        <KitEmptyState
          :icon="BatteryMedium"
          :title="t('tests.battery.levelLabel')"
          :body="t('tests.battery.measuring')"
        />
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
            :values="sparkValues"
            :width="220"
            :height="46"
            :tone="sparkTone"
            fill
            :min="0"
            :max="1"
            :label="t('tests.battery.sparklineLabel')"
          />
          <span class="battery__samples">
            {{ t('tests.battery.samplesLabel') }}: {{ samples.length }}
          </span>
        </div>
      </div>
    </template>

    <template #aside>
      <KitCard
        v-if="hasReading"
        padding="sm"
      >
        <dl class="readouts">
          <div class="readouts__row">
            <dt>{{ t('tests.battery.statusLabel') }}</dt>
            <dd>
              <KitBadge
                :tone="charging ? 'success' : 'neutral'"
                size="sm"
              >
                {{ charging ? t('tests.battery.charging') : t('tests.battery.notCharging') }}
              </KitBadge>
            </dd>
          </div>
          <div class="readouts__row">
            <dt>{{ t('tests.battery.chargingTimeLabel') }}</dt>
            <dd>{{ chargingTimeText }}</dd>
          </div>
          <div class="readouts__row">
            <dt>{{ t('tests.battery.dischargingTimeLabel') }}</dt>
            <dd>{{ dischargingTimeText }}</dd>
          </div>
          <div class="readouts__row">
            <dt>{{ t('tests.battery.rateLabel') }}</dt>
            <dd>{{ rateText }}</dd>
          </div>
          <div class="readouts__row">
            <dt>{{ t('tests.battery.etaLabel') }}</dt>
            <dd>{{ etaText }}</dd>
          </div>
        </dl>
      </KitCard>

      <KitCallout
        v-if="hasReading && rate === null"
        tone="info"
        :title="t('tests.battery.rateLabel')"
      >
        {{ t('tests.battery.measuring') }}
      </KitCallout>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import TestLayout from '@/ui/TestLayout.vue';
import KitBadge from '@/ui/kit/KitBadge.vue';
import KitCallout from '@/ui/kit/KitCallout.vue';
import KitCard from '@/ui/kit/KitCard.vue';
import KitEmptyState from '@/ui/kit/KitEmptyState.vue';
import KitSparkline from '@/ui/kit/KitSparkline.vue';
import { BatteryMedium } from 'lucide-vue-next';
import { suggest } from '@/core/results';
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
const loadError = ref(false);
let disposed = false;
let stableSince: number | null = null;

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
const sparkTone = computed(() =>
  tone.value === 'danger' ? 'danger' : tone.value === 'warning' ? 'warning' : 'success',
);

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
const etaText = computed(
  () => formatDuration(eta.value, locale.value) ?? t('tests.battery.measuring'),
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
    unit: '%',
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
  chargingTimeSeconds: chargingTime.value ?? Infinity,
  dischargingTimeSeconds: dischargingTime.value ?? Infinity,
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
}

let onChange: (() => void) | null = null;
let stableTimer: number | null = null;

function armStableCheck(): void {
  if (stableTimer !== null) return;
  stableTimer = window.setTimeout(() => {
    stableTimer = null;
    if (hasReading.value && rate.value === null) {
      stableSince = Date.now();
    }
  }, STABLE_MS);
}

onMounted(async () => {
  if (!isSupported) return;
  disposed = false;
  try {
    const getBattery = (
      navigator as unknown as { getBattery: () => Promise<BatteryManagerLike> }
    ).getBattery;
    const b = await getBattery();
    if (disposed) return;
    battery.value = b;
    syncFromBattery(b);
    onChange = () => syncFromBattery(b);
    b.addEventListener('levelchange', onChange);
    b.addEventListener('chargingchange', onChange);
    b.addEventListener('chargingtimechange', onChange);
    b.addEventListener('dischargingtimechange', onChange);
    armStableCheck();
  } catch {
    if (!disposed) loadError.value = true;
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

const stableEnough = computed(
  () => hasReading.value && stableSince !== null && Date.now() - stableSince >= STABLE_MS,
);

watch(
  [hasReading, stableEnough, rate],
  () => {
    if (!hasReading.value) {
      suggest('battery', null);
    } else if (stableEnough.value) {
      suggest('battery', { verdict: 'pass', reasonKey: 'tests.battery.suggestOk' });
    } else {
      suggest('battery', { verdict: 'pass', reasonKey: 'tests.battery.suggestUnstable' });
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
}
.battery__samples {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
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