<template>
  <TestLayout
    :test-id="id"
    :title="t('tests.gamepad.title')"
    :details="details"
    :metrics="metrics"
    :can-pass="false"
  >
    <template #instructions>
      {{ t('tests.gamepad.instructions') }}
    </template>

    <template #visual>
      <div
        v-if="!supported"
        class="gp__stage"
      >
        <KitEmptyState
          :icon="Gamepad2"
          :title="t('tests.gamepad.unsupportedTitle')"
          :body="t('tests.gamepad.unsupportedBody')"
        />
      </div>

      <div
        v-else-if="pads.length === 0"
        class="gp__stage gp__stage--empty"
      >
        <!-- G1: the empty state is centred in the stage and carries a real
             disclosure instead of dead space under the copy. -->
        <KitEmptyState
          :icon="Gamepad2"
          :title="t('tests.gamepad.noPad')"
          :body="t('tests.gamepad.noPadBody')"
        >
          <template #actions>
            <details class="gp__connect">
              <summary class="gp__connect-summary">
                {{ t('tests.gamepad.connectTitle') }}
              </summary>
              <ul class="gp__connect-list">
                <li>{{ t('tests.gamepad.connectUsb') }}</li>
                <li>{{ t('tests.gamepad.connectBluetooth') }}</li>
                <li>{{ t('tests.gamepad.connectWake') }}</li>
              </ul>
            </details>
          </template>
        </KitEmptyState>
      </div>

      <div
        v-else
        class="gp__stage gp__stage--live"
      >
        <ControllerVisual
          :mapping="mapping"
          :axes="axes"
          :buttons="buttons"
          :values="values"
          :tested="tested"
        />
      </div>

      <p
        class="gp__sr"
        role="status"
        aria-live="polite"
      >
        {{ announcement }}
      </p>
    </template>

    <template
      v-if="pads.length > 0"
      #controls
    >
      <!-- The slot is conditional, not just its contents: TestLayout renders the
           toolbar whenever the slot is provided, so an empty one shows up as a
           bordered pill with nothing in it. -->
      <div class="gp__controls">
        <div class="gp__control">
          <span class="gp__control-label">{{ t('tests.gamepad.padPicker') }}</span>
          <PadPicker
            :pads="pads"
            :selected-index="selectedIndex"
            @update:selected-index="selectPad"
          />
        </div>
        <div class="gp__control">
          <span class="gp__control-label">{{ t('tests.gamepad.deadzone') }}</span>
          <KitSegmented
            :model-value="deadzoneKey"
            :options="deadzoneOptions"
            size="sm"
            :label="t('tests.gamepad.deadzone')"
            @update:model-value="setDeadzone"
          />
        </div>
      </div>
    </template>

    <template #aside>
      <div class="gp__aside">
        <!-- With no pad there is no connection to describe: a "Connection" heading
             over nothing but the drift hint reads as a broken panel. -->
        <KitSection
          v-if="pads.length > 0"
          :title="t('tests.gamepad.connectionTitle')"
          :level="3"
        >
          <div class="gp__badges">
            <KitBadge
              v-if="pads.length > 0"
              :tone="'accent'"
            >
              {{ mapping === 'standard' ? t('tests.gamepad.standardMapping') : t('tests.gamepad.genericMapping') }}
            </KitBadge>
            <KitBadge
              v-if="pads.length > 0"
              tone="neutral"
            >
              {{ pollingText }} {{ t('tests.gamepad.rateUnit') }}
            </KitBadge>
          </div>
          <!-- The pad id is a long vendor/product string. It is a wrapping mono
               line, not a chip, so it never overflows or truncates. -->
          <p
            v-if="selectedPad"
            class="gp__pad-id"
          >
            {{ selectedPad.id }}
          </p>
          <p class="gp__aside-note">
            {{ t('tests.gamepad.restHint') }}
          </p>
        </KitSection>

        <!-- No rumble actuator: say so once, in plain words, but only once there
             is a controller whose actuator could be missing. -->
        <KitCallout
          v-if="pads.length > 0 && !vibrationSupported"
          tone="neutral"
          :title="t('tests.gamepad.vibration')"
        >
          {{ t('tests.gamepad.vibrationUnavailable') }}
        </KitCallout>
      </div>
    </template>

    <template #default>
      <!-- The stage empty state already says "No controller detected yet." and
           why; repeating it in a callout underneath read as two empty states. -->
      <div
        v-if="pads.length > 0"
        class="gp__body"
      >
        <KitTabs
          :model-value="tab"
          :tabs="tabs"
          :label="t('tests.gamepad.title')"
          @update:model-value="setTab"
        >
          <template #panel="{ active }">
            <div
              v-if="active === 'sticks'"
              class="gp__sticks"
            >
              <StickPanel
                :title="t('tests.gamepad.leftStick')"
                :x="leftX"
                :y="leftY"
                :drift="leftDrift"
                :circularity="leftCircularity"
                :samples="leftSamples"
                :sampled="leftSampled"
                :rest-count="leftRestCount"
                :deadzone="deadzone"
              />
              <StickPanel
                :title="t('tests.gamepad.rightStick')"
                :x="rightX"
                :y="rightY"
                :drift="rightDrift"
                :circularity="rightCircularity"
                :samples="rightSamples"
                :sampled="rightSampled"
                :rest-count="rightRestCount"
                :deadzone="deadzone"
              />
            </div>

            <div
              v-else-if="active === 'triggers'"
              class="gp__triggers"
            >
              <TriggerPanel
                :left="leftTrigger"
                :right="rightTrigger"
              />
            </div>

            <div
              v-else
              class="gp__vibration"
            >
              <VibrationPanel
                :supported="vibrationSupported"
                :tested="vibrationTested"
                :failed="vibrationFailed"
                @play="playEffect"
              />
            </div>
          </template>
        </KitTabs>
      </div>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { Gamepad2 } from 'lucide-vue-next';
import TestLayout from '@/ui/TestLayout.vue';
import KitSegmented from '@/ui/kit/KitSegmented.vue';
import KitTabs from '@/ui/kit/KitTabs.vue';
import KitSection from '@/ui/kit/KitSection.vue';
import KitBadge from '@/ui/kit/KitBadge.vue';
import KitCallout from '@/ui/kit/KitCallout.vue';
import KitEmptyState from '@/ui/kit/KitEmptyState.vue';
import { suggest } from '@/core/results';
import type { Metric, Tone } from '@/core/types';
import ControllerVisual from './ControllerVisual.vue';
import StickPanel from './StickPanel.vue';
import TriggerPanel from './TriggerPanel.vue';
import VibrationPanel from './VibrationPanel.vue';
import PadPicker from './PadPicker.vue';
import {
    DEADZONE_PRESETS,
    STANDARD_BUTTON_COUNT,
    applyDeadzone,
    buttonCoverage,
    circularityError,
    createTriggerRange,
    detectStickDrift,
    driftPercent,
    driftTone,
    estimatePollingHz,
    evaluateVerdict,
    sampledSectors,
    triggerPeak,
    triggerRangeReducer,
} from './logic';
import type { StickPoint, TriggerRange } from './logic';

interface PadLike {
    readonly vibrationActuator?: VibrationActuatorLike;
    index: number;
    id: string;
    mapping: string;
    axes: readonly number[];
    buttons: readonly { pressed: boolean; touched: boolean; value: number }[];
    timestamp: number;
    connected: boolean;
}

interface VibrationActuatorLike {
    playEffect: (type: string, params: Record<string, number>) => Promise<string>;
}

const id = 'gamepad';
const { t } = useI18n();

const supported = typeof navigator !== 'undefined' && 'getGamepads' in navigator;
const pads = ref<PadLike[]>([]);
const selectedIndex = ref<number | null>(null);
const tab = ref('sticks');
const deadzoneKey = ref('15');
const vibrationTested = ref(false);
const vibrationFailed = ref(false);

const buttons = ref<boolean[]>([]);
const values = ref<number[]>([]);
const axes = ref<number[]>([]);
const tested = ref<boolean[]>([]);
const leftTrigger = ref<TriggerRange>(createTriggerRange());
const rightTrigger = ref<TriggerRange>(createTriggerRange());
const pollingHz = ref(0);

const leftSamples = ref<StickPoint[]>([]);
const rightSamples = ref<StickPoint[]>([]);
const leftRestCount = ref(0);
const rightRestCount = ref(0);

const timestamps: number[] = [];

const deadzone = computed(() => {
    const parsed = Number(deadzoneKey.value);
    return Number.isFinite(parsed) ? parsed / 100 : 0.15;
});

const deadzoneOptions = computed(() =>
    DEADZONE_PRESETS.map(preset => ({
        value: String(Math.round(preset * 100)),
        label: `${Math.round(preset * 100)}%`,
    })),
);

const tabs = computed(() => [
    { value: 'sticks', label: t('tests.gamepad.sticksTitle') },
    { value: 'triggers', label: t('tests.gamepad.triggersTitle') },
    { value: 'vibration', label: t('tests.gamepad.vibration') },
]);

const selectedPad = computed(
    () => pads.value.find(pad => pad.index === selectedIndex.value) ?? null,
);

const mapping = computed(() => selectedPad.value?.mapping ?? '');

const leftX = computed(() => applyDeadzone(axes.value[0] ?? 0, 0));
const leftY = computed(() => applyDeadzone(axes.value[1] ?? 0, 0));
const rightX = computed(() => applyDeadzone(axes.value[2] ?? 0, 0));
const rightY = computed(() => applyDeadzone(axes.value[3] ?? 0, 0));

const leftDrift = computed(() => detectStickDrift(leftSamples.value, deadzone.value));
const rightDrift = computed(() => detectStickDrift(rightSamples.value, deadzone.value));

const leftCircularity = computed(() => circularityError(leftSamples.value));
const rightCircularity = computed(() => circularityError(rightSamples.value));

const leftSampled = computed(() => sampledSectors(leftSamples.value));
const rightSampled = computed(() => sampledSectors(rightSamples.value));

const buttonSummary = computed(() => buttonCoverage(tested.value));

const leftDriftPct = computed(() => driftPercent(leftDrift.value.meanOffset));
const rightDriftPct = computed(() => driftPercent(rightDrift.value.meanOffset));

function format(value: number, digits: number, suffix = ''): string {
    if (!Number.isFinite(value)) return '—';
    return `${value.toLocaleString(undefined, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    })}${suffix}`;
}

const leftDriftText = computed(() =>
    leftRestCount.value === 0 ? '—' : format(leftDriftPct.value, 1, '%'),
);
const rightDriftText = computed(() =>
    rightRestCount.value === 0 ? '—' : format(rightDriftPct.value, 1, '%'),
);

type MetricTone = Tone;


const leftDriftTone = computed<MetricTone>(() =>
    leftRestCount.value === 0 ? 'neutral' : driftTone(leftDriftPct.value),
);
const rightDriftTone = computed<MetricTone>(() =>
    rightRestCount.value === 0 ? 'neutral' : driftTone(rightDriftPct.value),
);

function circularityTone(coverage: number): MetricTone {
    if (coverage <= 0) return 'neutral';
    if (coverage >= 0.9) return 'success';
    return 'warning';
}

const leftCircularityText = computed(() =>
    leftCircularity.value.coveredSectors === 0
        ? '—'
        : format(leftCircularity.value.coverage * 100, 0, '%'),
);
const rightCircularityText = computed(() =>
    rightCircularity.value.coveredSectors === 0
        ? '—'
        : format(rightCircularity.value.coverage * 100, 0, '%'),
);

const triggersFull = computed(
    () => leftTrigger.value.fullRange && rightTrigger.value.fullRange,
);

const triggerRangeText = computed(() => {
    // The peak is the number that matters; a bare "62–62% / 38–38%" pair read
    // as two unexplained ranges, so each side is named.
    const left = triggerPeak(leftTrigger.value);
    const right = triggerPeak(rightTrigger.value);
    if (left === null && right === null) return '—';
    const leftText = left === null ? '—' : format(left, 0, '%');
    const rightText = right === null ? '—' : format(right, 0, '%');
    return `LT ${leftText} · RT ${rightText}`;
});

const buttonsTestedText = computed(() =>
    pads.value.length === 0 || buttonSummary.value.total === 0
        ? '—'
        : `${buttonSummary.value.testedCount} / ${buttonSummary.value.total}`,
);

const pollingText = computed(() =>
    pollingHz.value > 0 ? format(pollingHz.value, 0) : '—',
);

const vibrationSupported = computed(() => {
    const pad = selectedPad.value as (PadLike & { vibrationActuator?: VibrationActuatorLike }) | null;
    return Boolean(pad?.vibrationActuator);
});

const vibrationText = computed(() => {
    // No pad, no reading: every other metric shows an em dash until there is a
    // controller to measure, and "Unsupported" next to no controller at all
    // reads as a verdict about hardware that was never connected.
    if (pads.value.length === 0) return '—';
    if (!vibrationSupported.value) return t('tests.gamepad.unsupported');
    return vibrationTested.value ? t('tests.gamepad.yes') : t('tests.gamepad.no');
});

const details = computed<Record<string, string | number | boolean>>(() => ({
    connectedPads: pads.value.length,
    selectedPadIndex: selectedIndex.value ?? -1,
    standardMapped: mapping.value === 'standard',
    buttonCount: buttons.value.length,
    buttonsTested: buttonSummary.value.testedCount,
    buttonCoverage: Math.round(buttonSummary.value.ratio * 1000) / 10,
    axisCount: axes.value.length,
    leftStickMeanOffset: Math.round(leftDrift.value.meanOffset * 1000) / 1000,
    leftStickMaxOffset: Math.round(leftDrift.value.maxOffset * 1000) / 1000,
    leftStickNoise: Math.round(leftDrift.value.noise * 1000) / 1000,
    leftStickDrifting: leftDrift.value.drifting,
    rightStickMeanOffset: Math.round(rightDrift.value.meanOffset * 1000) / 1000,
    rightStickMaxOffset: Math.round(rightDrift.value.maxOffset * 1000) / 1000,
    rightStickNoise: Math.round(rightDrift.value.noise * 1000) / 1000,
    rightStickDrifting: rightDrift.value.drifting,
    leftStickCircularityError: Math.round(leftCircularity.value.error * 1000) / 1000,
    leftStickCircularityCoverage: Math.round(leftCircularity.value.coverage * 100),
    rightStickCircularityError: Math.round(rightCircularity.value.error * 1000) / 1000,
    rightStickCircularityCoverage: Math.round(rightCircularity.value.coverage * 100),
    leftTriggerMin: leftTrigger.value.min,
    leftTriggerMax: leftTrigger.value.max,
    leftTriggerFullRange: leftTrigger.value.fullRange,
    rightTriggerMin: rightTrigger.value.min,
    rightTriggerMax: rightTrigger.value.max,
    rightTriggerFullRange: rightTrigger.value.fullRange,
    vibrationSupported: vibrationSupported.value,
    vibrationTested: vibrationTested.value,
    deadzonePercent: Math.round(deadzone.value * 100),
    pollingHz: pollingHz.value,
}));

const metrics = computed<Metric[]>(() => {
    const list: Metric[] = [
        {
            key: 'buttonsTested',
            labelKey: 'tests.gamepad.metrics.buttonsTested',
            value: buttonsTestedText.value,
            tone: buttonSummary.value.ratio >= 1 ? ('success' as const) : ('neutral' as const),
        },
        {
            key: 'leftDrift',
            labelKey: 'tests.gamepad.metrics.leftDrift',
            value: leftRestCount.value === 0 ? '—' : leftDriftText.value,
            tone: leftRestCount.value === 0 ? ('neutral' as const) : leftDriftTone.value,
        },
        {
            key: 'rightDrift',
            labelKey: 'tests.gamepad.metrics.rightDrift',
            value: rightRestCount.value === 0 ? '—' : rightDriftText.value,
            tone: rightRestCount.value === 0 ? ('neutral' as const) : rightDriftTone.value,
        },
        {
            key: 'leftCircularity',
            labelKey: 'tests.gamepad.metrics.leftCircularity',
            value: leftCircularityText.value,
            tone: circularityTone(leftCircularity.value.coverage),
        },
        {
            key: 'rightCircularity',
            labelKey: 'tests.gamepad.metrics.rightCircularity',
            value: rightCircularityText.value,
            tone: circularityTone(rightCircularity.value.coverage),
        },
        {
            key: 'triggerRange',
            labelKey: 'tests.gamepad.metrics.triggerRange',
            value: triggerRangeText.value,
            tone: triggersFull.value ? ('success' as const) : ('neutral' as const),
        },
        {
            key: 'pollingHz',
            labelKey: 'tests.gamepad.metrics.pollingHz',
            value: pollingText.value,
            // A unit is only meaningful next to a real number, never next to an em dash.
            unit: pollingHz.value > 0 ? t('tests.gamepad.rateUnit') : undefined,
            tone: 'neutral' as const,
        },
        {
            key: 'vibration',
            labelKey: 'tests.gamepad.metrics.vibration',
            value: vibrationText.value,
            tone: 'neutral' as const,
        },
    ];
    return list;
});

const announcement = computed(() => {
    const summary = buttonSummary.value;
    if (summary.total === 0) return '';
    if (summary.testedCount >= summary.total) {
        return t('tests.gamepad.a11yAnnounceAll', { total: summary.total });
    }
    return t('tests.gamepad.a11yAnnounce', {
        tested: summary.testedCount,
        total: summary.total,
    });
});

function setTab(value: string | number): void {
    tab.value = String(value);
}

function setDeadzone(value: string | number): void {
    deadzoneKey.value = String(value);
}

function selectPad(index: number): void {
    if (index === selectedIndex.value) return;
    selectedIndex.value = index;
    resetPadState();
}

function resetPadState(): void {
    buttons.value = [];
    values.value = [];
    axes.value = [];
    tested.value = [];
    leftSamples.value = [];
    rightSamples.value = [];
    leftRestCount.value = 0;
    rightRestCount.value = 0;
    leftTrigger.value = createTriggerRange();
    rightTrigger.value = createTriggerRange();
    pollingHz.value = 0;
    vibrationTested.value = false;
    vibrationFailed.value = false;
    timestamps.length = 0;
}

function readPads(): void {
    if (!supported) return;
    const raw: readonly (Gamepad | null)[] = navigator.getGamepads
        ? Array.from(navigator.getGamepads())
        : [];
    const connected: PadLike[] = [];
    for (const pad of raw) {
        if (pad && pad.connected) {
            connected.push({
                index: pad.index,
                id: pad.id,
                mapping: pad.mapping,
                axes: pad.axes,
                buttons: pad.buttons,
                timestamp: pad.timestamp,
                connected: pad.connected,
                vibrationActuator: (
                    pad as Gamepad & { vibrationActuator?: VibrationActuatorLike }
                ).vibrationActuator,
            });
        }
    }
    pads.value = connected;
    if (connected.length === 0) {
        if (selectedIndex.value !== null) {
            selectedIndex.value = null;
            resetPadState();
        }
        return;
    }
    if (
        selectedIndex.value === null ||
        !connected.some(pad => pad !== null && pad.index === selectedIndex.value)
    ) {
        selectedIndex.value = connected[0]!.index;
        resetPadState();
    }
}

function onConnected(): void {
    readPads();
}

function onDisconnected(): void {
    readPads();
}

function samplePad(): void {
    const pad = selectedPad.value;
    if (!pad) return;

    const buttonStates: boolean[] = [];
    const buttonValues: number[] = [];
    const nextTested = tested.value.slice();
    const length = Math.max(pad.buttons.length, nextTested.length);
    while (nextTested.length < length) nextTested.push(false);

    for (let i = 0; i < length; i += 1) {
        const button = pad.buttons[i];
        const pressed = Boolean(button && (button.pressed || button.value > 0.5));
        buttonStates.push(pressed);
        buttonValues.push(button ? button.value : 0);
        if (pressed) nextTested[i] = true;
    }
    buttons.value = buttonStates;
    values.value = buttonValues;
    tested.value = nextTested;

    axes.value = pad.axes.map(value => (Number.isFinite(value) ? value : 0));

    const lx = axes.value[0] ?? 0;
    const ly = axes.value[1] ?? 0;
    const rx = axes.value[2] ?? 0;
    const ry = axes.value[3] ?? 0;

    const leftOffset = Math.hypot(lx, ly);
    if (leftOffset <= deadzone.value) {
        leftRestCount.value += 1;
        if (leftSamples.value.length >= 600) leftSamples.value.shift();
        leftSamples.value.push({ x: lx, y: ly });
    } else if (leftRestCount.value > 0 && leftOffset > deadzone.value * 2) {
        leftRestCount.value = 0;
    }
    if (leftOffset > deadzone.value && leftSamples.value.length < 1200) {
        if (leftSamples.value.length >= 1200) leftSamples.value.shift();
        leftSamples.value.push({ x: lx, y: ly });
    }

    const rightOffset = Math.hypot(rx, ry);
    if (rightOffset <= deadzone.value) {
        rightRestCount.value += 1;
        if (rightSamples.value.length >= 600) rightSamples.value.shift();
        rightSamples.value.push({ x: rx, y: ry });
    } else if (rightRestCount.value > 0 && rightOffset > deadzone.value * 2) {
        rightRestCount.value = 0;
    }
    if (rightOffset > deadzone.value) {
        if (rightSamples.value.length >= 1200) rightSamples.value.shift();
        rightSamples.value.push({ x: rx, y: ry });
    }

    const lt = pad.buttons[6]?.value ?? 0;
    const rt = pad.buttons[7]?.value ?? 0;
    leftTrigger.value = triggerRangeReducer(leftTrigger.value, lt);
    rightTrigger.value = triggerRangeReducer(rightTrigger.value, rt);

    const stamp = pad.timestamp;
    if (Number.isFinite(stamp)) {
        timestamps.push(stamp);
        if (timestamps.length > 120) timestamps.shift();
        pollingHz.value = estimatePollingHz(timestamps).hz;
    }
}

async function playEffect(effect: 'weak' | 'strong' | 'pulse'): Promise<void> {
    const pad = selectedPad.value as (PadLike & { vibrationActuator?: VibrationActuatorLike }) | null;
    const actuator = pad?.vibrationActuator;
    if (!actuator) return;
    const params =
        effect === 'weak'
            ? { duration: 200, strongMagnitude: 0.2, weakMagnitude: 0.7 }
            : effect === 'strong'
              ? { duration: 200, strongMagnitude: 0.9, weakMagnitude: 0.2 }
              : { duration: 400, strongMagnitude: 0.6, weakMagnitude: 0.6 };
    try {
        await actuator.playEffect('dual-rumble', params);
        vibrationTested.value = true;
        vibrationFailed.value = false;
    } catch {
        vibrationFailed.value = true;
        vibrationTested.value = false;
    }
}

let raf = 0;
let scanTimer = 0;
let lastAnnounce = 0;
let lastAnnouncement = '';

let lastScan = 0;

function scanPads(): void {
    lastScan = performance.now();
    readPads();
}

function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    // rAF is throttled or paused entirely under load and in background tabs, so
    // pad detection also runs on its own timer: a controller plugged in during a
    // stalled paint must still be picked up.
    if (now - lastScan > 250) scanPads();
    samplePad();
    if (now - lastAnnounce > 2000) {
        lastAnnounce = now;
        const text = announcement.value;
        if (text && text !== lastAnnouncement) lastAnnouncement = text;
    }
}

function onVisibility(): void {
    if (!document.hidden) samplePad();
}

onMounted(() => {
    readPads();
    window.addEventListener('gamepadconnected', onConnected);
    window.addEventListener('gamepaddisconnected', onDisconnected);
    document.addEventListener('visibilitychange', onVisibility);
    // Poll from mount: browsers only reveal a pad after a button press, so the
    // pad can appear long after the module mounted.
    if (supported) raf = requestAnimationFrame(frame);
    // Detection must not depend on paints happening at all.
    scanTimer = window.setInterval(scanPads, 250);
});

onUnmounted(() => {
    cancelAnimationFrame(raf);
    window.clearInterval(scanTimer);
    window.removeEventListener('gamepadconnected', onConnected);
    window.removeEventListener('gamepaddisconnected', onDisconnected);
    document.removeEventListener('visibilitychange', onVisibility);
    suggest(id, null);
});

function refreshSuggestion(): void {
    const verdict = evaluateVerdict({
        hasPad: pads.value.length > 0,
        testedCount: buttonSummary.value.testedCount,
        buttonTotal: buttonSummary.value.total || STANDARD_BUTTON_COUNT,
        leftDriftPercent: leftDriftPct.value,
        rightDriftPercent: rightDriftPct.value,
        leftDriftKnown: leftRestCount.value > 0,
        rightDriftKnown: rightRestCount.value > 0,
        leftCircularity: leftCircularity.value.coverage,
        rightCircularity: rightCircularity.value.coverage,
        leftTrigger: leftTrigger.value,
        rightTrigger: rightTrigger.value,
    });
    if (!verdict) {
        suggest(id, null);
        return;
    }
    suggest(id, {
        verdict: verdict.kind,
        reasonKey: verdict.reasonKey,
        params: verdict.params,
    });
}

function syncMetrics(): void {
    // R15: TestLayout already publishes props.metrics via setMetrics, so the
    // module must not write the same key a second time.
    refreshSuggestion();
}

// Keep the store's metrics and the suggested verdict live as evidence arrives.
watch(
    [
        () => buttonSummary.value.testedCount,
        leftDriftText,
        rightDriftText,
        leftCircularityText,
        rightCircularityText,
        triggerRangeText,
        pollingText,
        vibrationText,
    ],
    () => syncMetrics(),
);
</script>

<style scoped>
.gp__stage {
    display: grid;
    place-items: center;
    min-height: 320px;
    width: 100%;
}
.gp__stage--live {
    padding: var(--sp-2) 0;
}
.gp__stage--empty {
    /* G1: the empty state is centred vertically, so the stage is not top-heavy. */
    min-height: 360px;
    padding: var(--sp-6) 0;
}
/* G1: the connect disclosure replaces the decorative pulse ring. */
.gp__connect {
    max-width: 46ch;
    text-align: left;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-2);
    padding: var(--sp-2) var(--sp-3);
}
.gp__connect-summary {
    cursor: pointer;
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--color-text-2);
}
.gp__connect-list {
    margin: var(--sp-2) 0 0;
    padding-left: var(--sp-4);
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    font-size: var(--fs-xs);
    line-height: var(--lh-normal);
    color: var(--color-text-3);
}
.gp__body {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
}
.gp__sticks {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: var(--sp-5);
}
.gp__triggers,
.gp__vibration {
    width: 100%;
}
.gp__controls {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--sp-4);
    min-width: 0;
}
.gp__control {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    min-width: 0;
}
.gp__control-label {
    font-size: var(--fs-xs);
    font-weight: var(--fw-medium);
    color: var(--color-text-3);
}
.gp__aside {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
}
.gp__badges {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    margin-bottom: var(--sp-3);
    min-width: 0;
}
.gp__badges :deep(.kit-badge) {
    max-width: 100%;
}
/* The pad id is a long vendor/product string: a wrapping mono line at the
   smallest text size, never a chip that overflows. */
.gp__pad-id {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    line-height: var(--lh-normal);
    color: var(--color-text-2);
    margin: 0 0 var(--sp-3);
    overflow-wrap: anywhere;
    min-width: 0;
}
.gp__aside-note {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
    margin: 0;
    max-width: 34ch;
    line-height: var(--lh-normal);
}
.gp__sr {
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
/* G1: the connect disclosure is the empty state's action. */
</style>
