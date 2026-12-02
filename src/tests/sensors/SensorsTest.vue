<template>
  <TestLayout
    test-id="sensors"
    :title="t('tests.sensors.title')"
    :details="details"
    :can-pass="canPass"
    :metrics="metrics"
  >
    <template #instructions>
      {{ t('tests.sensors.instructions') }}
    </template>

    <template #visual>
      <div class="stage">
        <!-- N4: the empty state and the live visualisation are mutually exclusive.
             Showing both doubled the stage height on a phone and contradicted
             itself (an amber "No data" next to an "Enable" button). -->
        <div
          v-if="summary === 'none-detected'"
          class="stage__empty"
          data-testid="no-sensors"
        >
          <KitEmptyState
            :icon="Compass"
            :title="t('tests.sensors.noSensors')"
            :body="t('tests.sensors.noSensorsBody')"
          >
            <template #actions>
              <KitButton
                variant="primary"
                data-testid="no-sensors-skip"
                @click="onSkip"
              >
                {{ t('tests.sensors.skipThisTest') }}
              </KitButton>
            </template>
          </KitEmptyState>
        </div>

        <div
          v-else
          class="stage__grid"
        >
          <figure class="device">
            <div
              class="device__scene"
              role="img"
              :aria-label="phoneAria"
            >
              <div
                class="device__phone"
                :style="deviceStyle"
              >
                <span class="device__face device__face--front">
                  <span class="device__grid" />
                </span>
                <span class="device__face device__face--back" />
                <span class="device__face device__face--left" />
                <span class="device__face device__face--right" />
                <span class="device__face device__face--top" />
                <span class="device__face device__face--bottom" />
              </div>
            </div>
            <figcaption class="device__caption">
              <span class="device__caption-label">{{ t('tests.sensors.phoneLabel') }}</span>
              <span class="device__caption-value">{{ phoneAria }}</span>
            </figcaption>
          </figure>

          <div class="level">
            <span class="level__label">{{ t('tests.sensors.bubbleLabel') }}</span>
            <div
              class="level__dial"
              role="img"
              :aria-label="levelAria"
            >
              <span class="level__ring" />
              <span class="level__axis level__axis--x" />
              <span class="level__axis level__axis--y" />
              <span
                class="level__bubble"
                :style="bubbleStyle"
              />
            </div>
            <!-- N6: the number under the dial is labelled, so it never reads as a
                 stray dash. -->
            <span class="level__value">{{ tiltText }}</span>
          </div>

          <!-- N4/N5: the charts belong to the live branch, so they are never
               rendered underneath the no-sensors empty state. -->
          <div class="charts">
            <div
              v-for="chart in charts"
              :key="chart.key"
              class="chart"
            >
              <div class="chart__head">
                <span class="chart__title">{{ chart.title }}</span>
                <!-- N5: the axis legend is shown once, in the header. -->
                <span class="chart__legend">
                  <span
                    v-for="l in chart.legend"
                    :key="l.label"
                    class="chart__legend-item"
                  >
                    <span
                      class="chart__swatch"
                      :style="{ background: l.color }"
                      aria-hidden="true"
                    />
                    {{ l.label }}
                  </span>
                </span>
              </div>
              <canvas
                :ref="(el) => setCanvas(chart.key, el)"
                class="chart__canvas"
                role="img"
                :aria-label="chart.aria"
              />
              <!-- N5: values read "—" until a real sample arrives, and the axis
                   letter lives only in the legend above. -->
              <div class="chart__values">
                <span
                  v-for="v in chart.values"
                  :key="v.label"
                  class="chart__value"
                >
                  <span
                    class="chart__swatch"
                    :style="{ background: v.color }"
                    aria-hidden="true"
                  />
                  <span class="chart__value-number">{{ v.text }}</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        <p
          class="visually-hidden"
          aria-live="polite"
        >
          {{ liveText }}
        </p>
      </div>
    </template>

    <template #controls>
      <!-- N4: the enable button is only offered while permission is actually
           pending, and never alongside the "no sensors detected" empty state. -->
      <KitButton
        v-if="showPermissionButton"
        variant="primary"
        data-testid="permission-button"
        @click="requestPermission"
      >
        <template #leading>
          <ShieldQuestion :size="15" />
        </template>
        {{ t('tests.sensors.permissionButton') }}
      </KitButton>
      <KitButton
        v-if="vibrationSupported"
        variant="secondary"
        data-testid="vibration-button"
        @click="vibrate"
      >
        <template #leading>
          <Vibrate :size="15" />
        </template>
        {{ t('tests.sensors.vibrationButton') }}
      </KitButton>
      <KitSegmented
        v-if="showVibrationAnswer"
        :model-value="vibrationAnswer"
        :options="vibrationOptions"
        :label="t('tests.sensors.vibrationQuestion')"
        size="sm"
        @update:model-value="onVibrationAnswer"
      />
    </template>

    <template #aside>
      <KitCallout
        v-if="permissionStatus === 'denied'"
        tone="warning"
        :title="t('tests.sensors.permissionTitle')"
      >
        {{ t('tests.sensors.permissionBody') }}
        <template #actions>
          <KitButton
            variant="secondary"
            size="sm"
            data-testid="permission-retry"
            @click="requestPermission"
          >
            {{ t('tests.sensors.permissionButton') }}
          </KitButton>
        </template>
      </KitCallout>

      <KitCard padding="sm">
        <div class="sensors">
          <div class="sensors__head">
            <span class="sensors__title">{{ t('tests.sensors.listTitle') }}</span>
            <span class="sensors__count">{{ activeCount }}/{{ sensorKeys.length }}</span>
          </div>
          <ul class="sensors__list">
            <li
              v-for="key in sensorKeys"
              :key="key"
              class="sensors__item"
            >
              <span class="sensors__name">{{ sensorName(key) }}</span>
              <span :data-testid="`sensor-status-${key}`">
                <KitBadge
                  :tone="sensorBadgeTone(statusOf(key))"
                  size="sm"
                  dot
                >
                  {{ statusLabel(statusOf(key)) }}
                </KitBadge>
              </span>
            </li>
          </ul>
        </div>
      </KitCard>

      <!-- N3: this card is titled, shows each value once, and every value is
           neutral text (no status colour, no duplicate "landscape-primary"). -->
      <KitCard padding="sm">
        <div class="specs">
          <div class="specs__head">
            <span class="sensors__title">{{ t('tests.sensors.orientationTitle') }}</span>
          </div>
          <dl class="specs__list">
            <div class="specs__row">
              <dt>{{ t('tests.sensors.orientationType') }}</dt>
              <dd>{{ screenType || '—' }}</dd>
            </div>
            <div class="specs__row">
              <dt>{{ t('tests.sensors.orientationAngle') }}</dt>
              <dd>{{ screenAngleText }}</dd>
            </div>
            <div class="specs__row">
              <dt>{{ t('tests.sensors.pitchLabel') }}</dt>
              <dd>{{ fmtDeg(pitch) }}</dd>
            </div>
            <div class="specs__row">
              <dt>{{ t('tests.sensors.rollLabel') }}</dt>
              <dd>{{ fmtDeg(roll) }}</dd>
            </div>
            <div class="specs__row">
              <dt>{{ t('tests.sensors.alphaLabel') }}</dt>
              <dd>{{ fmtDeg(alpha) }}</dd>
            </div>
          </dl>
        </div>
      </KitCard>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import TestLayout from '@/ui/TestLayout.vue';
import KitBadge from '@/ui/kit/KitBadge.vue';
import KitButton from '@/ui/kit/KitButton.vue';
import KitCallout from '@/ui/kit/KitCallout.vue';
import KitCard from '@/ui/kit/KitCard.vue';
import KitEmptyState from '@/ui/kit/KitEmptyState.vue';
import KitSegmented from '@/ui/kit/KitSegmented.vue';
import { suggest, skip } from '@/core/results';
import { useGuided } from '@/ui/shell/useGuided';
import { useModuleStates } from '@/ui/shell/useModuleStates';
import { useRouter } from 'vue-router';
import { Compass, ShieldQuestion, Vibrate } from 'lucide-vue-next';
import { useSensors } from './useSensors';
import { sensorBadgeTone, sensorStateKey } from './logic';
import type { Metric } from '@/core/types';

interface SeriesDef {
  label: string;
  color: string;
  pick: (s: SensorSnapshot) => number;
}

interface SensorSnapshot {
  ax: number;
  ay: number;
  az: number;
  gx: number;
  gy: number;
  gz: number;
}

const { t } = useI18n();

const {
  availability,
  pitch,
  roll,
  alpha,
  accel,
  gyro,
  gravityMag,
  sampleRate,
  screenType,
  screenAngle,
  vibrationSupported,
  vibrationResult,
  needsPermission,
  permissionStatus,
  sensorKeys,
  summary,
  canPass,
  orientationActive,
  motionActive,
  orientationStatus,
  motionStatus,
  statusOf,
  gravityOk,
  bubbleStyle,
  deviceStyle,
  details,
  statusLabel,
  requestPermission,
  vibrate,
  history,
  CHART_WINDOW_MS,
  start,
} = useSensors();

/* ---------- chart definitions ---------- */
const series: Record<'accel' | 'gyro', SeriesDef[]> = {
  accel: [
    { label: 'X', color: 'var(--color-accent)', pick: (s) => s.ax },
    { label: 'Y', color: 'var(--color-data-2)', pick: (s) => s.ay },
    { label: 'Z', color: 'var(--color-data-3)', pick: (s) => s.az },
  ],
  gyro: [
    { label: 'α', color: 'var(--color-accent)', pick: (s) => s.gx },
    { label: 'β', color: 'var(--color-data-2)', pick: (s) => s.gy },
    { label: 'γ', color: 'var(--color-data-3)', pick: (s) => s.gz },
  ],
};

const canvasEls: Record<string, HTMLCanvasElement | null> = { accel: null, gyro: null };

function setCanvas(key: string, el: unknown): void {
  canvasEls[key] = (el as HTMLCanvasElement | null) ?? null;
  if (canvasEls[key]) resizeCanvas(key);
}

function snapshot(): SensorSnapshot {
  return {
    ax: accel.value.x,
    ay: accel.value.y,
    az: accel.value.z,
    gx: gyro.value.x,
    gy: gyro.value.y,
    gz: gyro.value.z,
  };
}

const charts = computed(() => {
  const snap = snapshot();
  // N5: a missing sample renders as an em dash, never as "0.00".
  const fmt = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '—');
  const has = (key: 'accel' | 'gyro') => history.value[key].length > 0;
  return [
    {
      key: 'accel',
      title: t('tests.sensors.chartAccelTitle'),
      legend: series.accel.map((s) => ({ label: s.label, color: s.color })),
      values: series.accel.map((s) => ({
        label: s.label,
        color: s.color,
        text: has('accel') ? fmt(s.pick(snap)) : '—',
      })),
      aria: `${t('tests.sensors.chartAccelTitle')}: X ${fmt(snap.ax)}, Y ${fmt(snap.ay)}, Z ${fmt(snap.az)}`,
    },
    {
      key: 'gyro',
      title: t('tests.sensors.chartGyroTitle'),
      legend: series.gyro.map((s) => ({ label: s.label, color: s.color })),
      values: series.gyro.map((s) => ({
        label: s.label,
        color: s.color,
        // P2: a dash until the gyroscope has actually reported a sample.
        text: has('gyro') ? fmt(s.pick(snap)) : '—',
      })),
      aria: `${t('tests.sensors.chartGyroTitle')}: X ${has('gyro') ? fmt(snap.gx) : '—'}, Y ${has('gyro') ? fmt(snap.gy) : '—'}, Z ${has('gyro') ? fmt(snap.gz) : '—'}`,
    },
  ];
});

/* ---------- canvas painting ---------- */
let rafId: number | null = null;
let lastPaint = 0;
let lastAria = 0;
const nowMs = ref(0);
const phoneAria = ref('—');
const levelAria = ref('—');
const liveText = ref('');
const sizes: Record<string, { w: number; h: number; dpr: number }> = {};

function resizeCanvas(key: string): void {
  const canvas = canvasEls[key];
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 320;
  const h = canvas.clientHeight || 54;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  sizes[key] = { w, h, dpr };
}

function cssVar(name: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || '#888';
}

const colorCache: Record<string, string> = {};
function cachedColor(varName: string): string {
  const key = varName;
  if (!colorCache[key]) colorCache[key] = cssVar(varName);
  return colorCache[key];
}

function clearColorCache(): void {
  for (const k of Object.keys(colorCache)) delete colorCache[k];
}

function paintChart(key: 'accel' | 'gyro'): void {
  const canvas = canvasEls[key];
  if (!canvas) return;
  const size = sizes[key] ?? { w: 320, h: 54, dpr: 1 };
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { w, h, dpr } = size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  // grid baseline
  ctx.strokeStyle = cachedColor('--color-border');
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h - 0.5);
  ctx.lineTo(w, h - 0.5);
  ctx.stroke();

  const points = history.value[key];
  const now = nowMs.value || performance.now();
  const start = now - CHART_WINDOW_MS;
  const visible = points.filter((p) => p.t >= start);

  const defs = series[key];
  const snap = snapshot();
  const values = defs.map((d) => visible.map((p) => d.pick({ ...snap, ...p })));
  const all = values.flat().filter((v) => Number.isFinite(v));
  const maxAbs = Math.max(1, ...all.map((v) => Math.abs(v)));

  defs.forEach((def, i) => {
    const seriesVals = values[i] ?? [];
    if (seriesVals.length < 2) return;
    ctx.strokeStyle = cachedColor(
      def.color === 'var(--color-accent)'
        ? '--color-accent'
        : def.color === 'var(--color-data-2)'
          ? '--color-data-2'
          : '--color-data-3',
    );
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    seriesVals.forEach((v, idx) => {
      const p = visible[idx];
      if (!p) return;
      const x = ((p.t - start) / CHART_WINDOW_MS) * w;
      const y = h / 2 - (v / maxAbs) * (h / 2 - 3);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  });
}

function paint(now: number): void {
  nowMs.value = now;
  if (now - lastPaint >= 100) {
    lastPaint = now;
    paintChart('accel');
    paintChart('gyro');
    phoneAria.value = `${t('tests.sensors.alphaLabel')} ${(alpha.value ?? 0).toFixed(0)}° · ${t(
      'tests.sensors.betaLabel',
    )} ${(pitch.value ?? 0).toFixed(0)}° · ${t('tests.sensors.gammaLabel')} ${(roll.value ?? 0).toFixed(0)}°`;
    levelAria.value = levelValue.value;
  }
  if (now - lastAria >= 2000) {
    lastAria = now;
    liveText.value = canPass.value
      ? t('tests.sensors.suggestMotionOk')
      : t('tests.sensors.noSensors');
  }
  rafId = requestAnimationFrame(paint);
}

function startLoop(): void {
  if (rafId === null) {
    resizeCanvas('accel');
    resizeCanvas('gyro');
    rafId = requestAnimationFrame(paint);
  }
}
function stopLoop(): void {
  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = null;
}
function onVisibility(): void {
  if (document.hidden) stopLoop();
  else startLoop();
}

/* ---------- resize + theme observers ---------- */
let ro: ResizeObserver | null = null;
let mo: MutationObserver | null = null;

/* ---------- vibration answer ---------- */
const vibrationAnswer = ref<'yes' | 'no' | ''>('');
const showVibrationAnswer = computed(
  () => vibrationResult.value === 'yes' || vibrationResult.value === 'no',
);
const vibrationOptions = [
  { value: 'yes', label: t('tests.sensors.vibrationYes') },
  { value: 'no', label: t('tests.sensors.vibrationNo') },
];
function onVibrationAnswer(value: string | number): void {
  vibrationAnswer.value = value === 'yes' ? 'yes' : 'no';
}

/* ---------- derived ---------- */
const activeCount = computed(
  () => sensorKeys.filter((k) => availability.value.sensors[k].status === 'active').length,
);

const levelValue = computed(() =>
  gravityMag.value === null ? '—' : `${gravityMag.value.toFixed(2)} m/s²`,
);

// N6: the figure under the level dial is a labelled tilt, never a bare dash.
const tiltText = computed(() =>
  gravityMag.value === null
    ? `${t('tests.sensors.tiltLabel')} —°`
    : `${t('tests.sensors.tiltLabel')} ${levelValue.value}`,
);

// N3: the screen angle is a number or an em dash, with the degree sign only
// when there is a number to carry it.
const screenAngleText = computed(() =>
  screenAngle.value === null ? '—' : `${screenAngle.value}°`,
);

// N4: "Enable motion sensors" is only honest while the browser is still
// waiting for permission — never on a device that reports no sensors at all.
const showPermissionButton = computed(
  () =>
    needsPermission.value &&
    permissionStatus.value !== 'granted' &&
    summary.value !== 'none-detected',
);

function fmtDeg(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—';
  return `${v.toFixed(1)}°`;
}

function sensorName(key: string): string {
  const map: Record<string, string> = {
    deviceOrientation: t('tests.sensors.metricOrientation'),
    deviceMotion: t('tests.sensors.metricMotion'),
    accelerometer: t('tests.sensors.sensorAccelerometer'),
    gyroscope: t('tests.sensors.sensorGyroscope'),
    magnetometer: t('tests.sensors.sensorMagnetometer'),
    ambientLight: t('tests.sensors.sensorAmbientLight'),
  };
  return map[key] ?? key;
}

const metrics = computed<Metric[]>(() => {
  // N2: the Readings rows are the same statuses, in the same words, as the
  // availability badges — one source of truth, no "No / Pending" contradiction.
  return [
    {
      key: 'orientation',
      labelKey: 'tests.sensors.metrics.orientation',
      value: t(sensorStateKey(orientationStatus.value)),
      tone: sensorBadgeTone(orientationStatus.value),
    },
    {
      key: 'motion',
      labelKey: 'tests.sensors.metrics.motion',
      value: t(sensorStateKey(motionStatus.value)),
      tone: sensorBadgeTone(motionStatus.value),
    },
    {
      key: 'sampleRateHz',
      labelKey: 'tests.sensors.metrics.sampleRateHz',
      value: sampleRate.value > 0 ? Math.round(sampleRate.value) : null,
      unit: sampleRate.value > 0 ? 'Hz' : undefined,
      tone: 'neutral',
    },
    {
      key: 'gravityMagnitude',
      labelKey: 'tests.sensors.metrics.gravityMagnitude',
      value: gravityMag.value === null ? null : Number(gravityMag.value.toFixed(2)),
      unit: gravityMag.value === null ? undefined : 'm/s²',
      tone: gravityMag.value === null ? 'neutral' : gravityOk.value ? 'success' : 'warning',
    },
    {
      key: 'vibration',
      labelKey: 'tests.sensors.metrics.vibration',
      value:
        vibrationResult.value === 'idle'
          ? null
          : vibrationResult.value === 'unsupported'
            ? t('tests.sensors.unsupported')
            : vibrationResult.value === 'yes'
              ? t('tests.sensors.yes')
              : t('tests.sensors.no'),
      tone:
        vibrationResult.value === 'yes'
          ? 'success'
          : vibrationResult.value === 'no'
            ? 'warning'
            : 'neutral',
    },

  ];
});

/* ---------- suggestion ---------- */
// A suggestion is an offer to conclude, so it only exists when there is
// evidence for a verdict. A desktop with no motion sensors at all is not a
// failing device — that case offers nothing and the user skips instead.
watch(
  () => [orientationActive.value, motionActive.value, gravityOk.value, canPass.value, summary.value] as const,
  () => {
    if (summary.value === 'none-detected') {
      suggest('sensors', null);
    } else if (canPass.value && orientationActive.value && motionActive.value && gravityOk.value) {
      suggest('sensors', { verdict: 'pass', reasonKey: 'tests.sensors.suggestMotionOk' });
    } else if (motionActive.value && !gravityOk.value) {
      // Readings are flowing but gravity is out of the 9.3–10.3 m/s² band:
      // the sensor is present and misbehaving, which is a real verdict.
      suggest('sensors', { verdict: 'fail', reasonKey: 'tests.sensors.suggestGravityOff' });
    } else {
      suggest('sensors', null);
    }
  },
  { immediate: true },
);

const guided = useGuided();
const router = useRouter();
const { nextUp } = useModuleStates();

// The empty state carries its own Skip: on a machine with no motion sensors
// the dock's Fail suggestion would be wrong, so skipping is the way out.
// R5: the guided-advance timer is held so it can be cancelled. A pending
// timeout that fires after the component unmounts navigates the user away from
// whatever page they have since opened.
let advanceTimer: number | null = null;

function clearAdvanceTimer(): void {
  if (advanceTimer !== null) {
    window.clearTimeout(advanceTimer);
    advanceTimer = null;
  }
}

function onSkip(): void {
  skip('sensors', details.value);
  if (!guided.guided.value) return;
  clearAdvanceTimer();
  advanceTimer = window.setTimeout(() => {
    advanceTimer = null;
    const next = nextUp('sensors');
    void router.push(next ? `/test/${next.id}` : '/report');
  }, 700);
}

onMounted(() => {
  document.addEventListener('visibilitychange', onVisibility);
  ro = new ResizeObserver(() => {
    resizeCanvas('accel');
    resizeCanvas('gyro');
  });
  Object.values(canvasEls).forEach((c) => c && ro?.observe(c));
  mo = new MutationObserver(() => clearColorCache());
  mo.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  void start();
  startLoop();
});

onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisibility);
  ro?.disconnect();
  ro = null;
  mo?.disconnect();
  mo = null;
  stopLoop();
  // R5: a pending guided advance must not outlive the component.
  clearAdvanceTimer();
  suggest('sensors', null);
});
</script>

<style scoped>
.stage {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  min-width: 0;
}
.stage__empty {
  display: grid;
  place-items: center;
  padding: var(--sp-6) 0;
}
.stage__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--sp-6);
  align-items: center;
  justify-items: center;
  transition: opacity var(--dur-3) var(--ease-out);
}
.stage__grid--dimmed {
  opacity: 0.4;
}

/* ---------- CSS 3D device ---------- */
.device {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-3);
  margin: 0;
  min-width: 0;
}
.device__scene {
  perspective: 900px;
  perspective-origin: 50% 45%;
  width: 168px;
  height: 300px;
  display: grid;
  place-items: center;
}
.device__phone {
  position: relative;
  width: 132px;
  height: 252px;
  transform-style: preserve-3d;
  transition: transform var(--dur-1) linear;
}
.device__face {
  position: absolute;
  inset: 0;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-lg);
  background: var(--color-surface-2);
}
.device__face--front {
  transform: translateZ(9px);
  background:
    linear-gradient(160deg, var(--color-accent-soft), transparent 62%),
    var(--color-surface-1);
  box-shadow: 0 0 0 4px var(--color-accent-soft), var(--shadow-2);
  display: grid;
  place-items: center;
  overflow: hidden;
}
.device__grid {
  width: 62%;
  height: 68%;
  border-radius: var(--radius-sm);
  background-image:
    linear-gradient(var(--color-border) 1px, transparent 1px),
    linear-gradient(90deg, var(--color-border) 1px, transparent 1px);
  background-size: 10px 10px;
  border: 1px solid var(--color-border);
}
.device__face--back {
  transform: rotateY(180deg) translateZ(9px);
  background: var(--color-surface-3);
}
.device__face--left {
  width: 18px;
  left: -9px;
  transform: rotateY(-90deg);
  transform-origin: right center;
  background: var(--color-surface-4);
}
.device__face--right {
  width: 18px;
  right: -9px;
  transform: rotateY(90deg);
  transform-origin: left center;
  background: var(--color-surface-4);
}
.device__face--top {
  height: 18px;
  top: -9px;
  transform: rotateX(90deg);
  transform-origin: center bottom;
  background: var(--color-surface-4);
}
.device__face--bottom {
  height: 18px;
  bottom: -9px;
  transform: rotateX(-90deg);
  transform-origin: center top;
  background: var(--color-surface-4);
}
.device__caption {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  text-align: center;
}
.device__caption-label {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.device__caption-value {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-sm);
  color: var(--color-text-2);
}

/* ---------- spirit level ---------- */
.level {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-2);
}
.level__label {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.level__dial {
  position: relative;
  width: 132px;
  height: 132px;
  border-radius: 50%;
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface-2);
  box-shadow: inset 0 0 0 6px var(--color-surface-1);
  display: grid;
  place-items: center;
}
.level__ring {
  position: absolute;
  width: 54px;
  height: 54px;
  border-radius: 50%;
  border: 1px dashed var(--color-border-strong);
}
.level__axis {
  position: absolute;
  background: var(--color-border);
}
.level__axis--x {
  width: 84%;
  height: 1px;
}
.level__axis--y {
  height: 84%;
  width: 1px;
}
.level__bubble {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--color-accent);
  box-shadow: 0 0 0 4px var(--color-accent-soft);
  transition: transform var(--dur-1) linear;
}
.level__value {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-sm);
  color: var(--color-text-2);
}

/* ---------- charts ---------- */
.charts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: var(--sp-3);
}
.chart {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1-5);
  padding: var(--sp-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-1);
  min-width: 0;
}
.chart__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-2);
}
.chart__title {
  font-size: var(--fs-xs);
  font-weight: var(--fw-medium);
  color: var(--color-text-3);
}
.chart__legend {
  display: flex;
  gap: var(--sp-2);
}
.chart__legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
}
.chart__swatch {
  width: 8px;
  height: 2px;
  border-radius: 2px;
  display: inline-block;
}
.chart__canvas {
  width: 100%;
  height: 54px;
  display: block;
}
.chart__values {
  display: flex;
  gap: var(--sp-3);
  flex-wrap: wrap;
}
.chart__value {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-xs);
}
.chart__value-label {
  color: var(--color-text-3);
}
.chart__value-number {
  color: var(--color-text);
}

/* ---------- availability list ---------- */
.sensors {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
}
.sensors__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.sensors__title {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--color-text);
}
.sensors__count {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
}
.sensors__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}
.sensors__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-2);
  padding: var(--sp-1-5) 0;
  border-bottom: 1px solid var(--color-border);
}
.sensors__item:last-child {
  border-bottom: none;
}
.sensors__name {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}

/* ---------- spec rows ---------- */
.specs {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  margin: 0;
}
.specs__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.specs__list {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1-5);
  margin: 0;
}
.specs__row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-3);
}
.specs dt {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.specs dd {
  margin: 0;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-sm);
  color: var(--color-text);
  text-align: right;
  overflow-wrap: anywhere;
}

@media (prefers-reduced-motion: reduce) {
  .device__phone,
  .level__bubble {
    transition: none;
  }
}

@media (max-width: 720px) {
  .stage__grid {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--sp-4);
  }
}
</style>