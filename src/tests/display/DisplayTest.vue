<template>
  <TestLayout
    test-id="display"
    :title="t('tests.display.title')"
    :details="details"
    :metrics="metrics"
    :can-pass="canPass"
    :suggestion="suggestion"
  >
    <template #instructions>
      {{ t('tests.display.instructions') }}
    </template>

    <template #visual>
      <!-- D7: the idle preview stage is gone. Everything it showed (resolution,
           refresh rate, defects) is already in the Readings aside, and D8 makes
           the sub-tests themselves the main stage. -->
      <div class="display">
        <div v-if="!acknowledged" class="display__warning" data-testid="photosensitivity-warning">
          <KitCallout tone="warning" :title="t('tests.display.warningTitle')">
            {{ t('tests.display.warning') }}
            <template #actions>
              <KitButton
                variant="secondary"
                size="sm"
                data-testid="ack-warning"
                @click="acknowledge"
              >
                {{ t('tests.display.ackWarning') }}
              </KitButton>
            </template>
          </KitCallout>
        </div>

        <div class="tabwrap">
          <KitTabs v-model="tab" :tabs="tabs" :label="t('tests.display.subtabsLabel')">
            <template #panel="{ active }">
              <DeadPixelsPanel
                v-if="active === 'dead'"
                @start="ranDead = true"
                @update:defects="deadDefects = $event"
              />
              <UniformityPanel
                v-else-if="active === 'uniformity'"
                @start="ranUniformity = true"
                @update:defects="uniformityDefects = $event"
              />
              <GradientPanel
                v-else-if="active === 'gradients'"
                @start="ranGradients = true"
                @update:banding="banding = $event"
              />
              <SharpnessPanel
                v-else-if="active === 'sharpness'"
                @update:defect="sharpnessDefect = $event"
              />
              <RefreshRatePanel
                v-else-if="active === 'refresh'"
                @update:refresh="onRefresh"
                @update:jitter="jitter = $event"
                @update:dropped="dropped = $event"
              />
              <CapabilityPanel v-else @update:capability="capability = $event" />
            </template>
          </KitTabs>
        </div>
      </div>
    </template>

    <template #aside>
      <!-- D6: same callout the microphone and webcam modules use. -->
      <KitCallout
        tone="info"
        :title="t('tests.display.asideTitle')"
        data-testid="display-aside-note"
      >
        {{ t('tests.display.asideNote') }}
      </KitCallout>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import TestLayout from '@/ui/TestLayout.vue'
import { KitButton, KitCallout, KitTabs } from '@/ui/kit'
import DeadPixelsPanel from './DeadPixelsPanel.vue'
import UniformityPanel from './UniformityPanel.vue'
import GradientPanel from './GradientPanel.vue'
import SharpnessPanel from './SharpnessPanel.vue'
import RefreshRatePanel from './RefreshRatePanel.vue'
import CapabilityPanel from './CapabilityPanel.vue'
import { useDisplayWarning } from './useDisplayWarning'
import {
  buildDisplayDetails,
  colorAt,
  displayCapabilityFromMediaQueries,
  normalizeDevicePixelRatio,
} from './logic'
import type { DisplayCapability, DisplayColor, RefreshRateEstimate } from './logic'
import type { Metric, Suggestion } from '@/core/types'
import { suggest } from '@/core/results'

type TabKey = 'dead' | 'uniformity' | 'gradients' | 'sharpness' | 'refresh' | 'colour'

const { t, acknowledged, acknowledge } = useDisplayWarning()
const tab = ref<TabKey>('dead')

const tabs = computed(() => [
  { value: 'dead', label: t('tests.display.deadPixels.title') },
  { value: 'uniformity', label: t('tests.display.uniformity.title') },
  { value: 'gradients', label: t('tests.display.gradient.title') },
  { value: 'sharpness', label: t('tests.display.sharpness.title') },
  { value: 'refresh', label: t('tests.display.refresh.title') },
  { value: 'colour', label: t('tests.display.colour.title') },
])

/* ---------------- previews ---------------- */

// D7: the idle preview tile is gone; the colour under test is still tracked so
// a marked dead-pixel defect can be named in the result details.
const activeColor = computed<DisplayColor>(() => colorAt(0))

/* ---------------- results ---------------- */

const deadDefects = ref(0)
const uniformityDefects = ref(0)
const banding = ref(false)
const sharpnessDefect = ref(false)
const refresh = ref<RefreshRateEstimate | null>(null)
const jitter = ref(0)
const dropped = ref(0)
const capability = ref<DisplayCapability | null>(null)
const dpr = ref(normalizeDevicePixelRatio(window.devicePixelRatio || 1))
const screenSize = ref({ width: window.screen.width, height: window.screen.height })
const fullscreenSupported = ref(typeof document.documentElement.requestFullscreen === 'function')

const resolution = computed(
  () => `${screenSize.value.width}×${screenSize.value.height} @${dpr.value}x`,
)

const totalDefects = computed(
  () =>
    deadDefects.value +
    uniformityDefects.value +
    (banding.value ? 1 : 0) +
    (sharpnessDefect.value ? 1 : 0),
)
// D1: Pass is available from the moment the test loads, with no action at all
// — no fullscreen run, no refresh measurement, no capability read and no
// photosensitivity acknowledgement. The only thing that disables it is a
// marked defect: then Fail is the honest verdict. The sub-tests, refresh rate
// and capability readout stay as optional evidence in the details/metrics.
const canPass = computed(() => totalDefects.value === 0)

// D1: a defect count is a result only once that sub-test's fullscreen pass has
// actually run. Opening a tab is not running it, so the evidence gate is `ran*`
// (set from the runner's @start); nothing here reads "tab opened".
const ranDead = ref(false)
const ranUniformity = ref(false)
const ranGradients = ref(false)

function onRefresh(value: RefreshRateEstimate): void {
  refresh.value = value
}

function computeSuggestion(): Suggestion | null {
  const measured = refresh.value !== null && refresh.value.estimatedHz > 0
  const defects = totalDefects.value
  if (defects > 0) {
    return {
      verdict: 'fail',
      reasonKey: 'tests.display.suggestDefects',
      params: { count: defects },
    }
  }
  // 0 defects by default is not evidence: the pass needs the dead-pixel,
  // uniformity and gradient sub-tests each *run* in the fullscreen runner at
  // least once, plus a completed refresh measurement. Opening a tab is not
  // running it, so only `ran*` counts here.
  const ranAll = ranDead.value && ranUniformity.value && ranGradients.value
  if (measured && ranAll && capability.value) {
    return {
      verdict: 'pass',
      reasonKey: 'tests.display.suggestClean',
      params: { hz: refresh.value?.nearestStandardHz ?? 0 },
    }
  }
  return null
}

const suggestion = computed(computeSuggestion)

watch(
  suggestion,
  (value) => {
    suggest('display', value)
  },
  { immediate: true },
)

const metrics = computed<Metric[]>(() => [
  {
    key: 'refreshHz',
    labelKey: 'tests.display.metrics.refreshHz',
    value: refresh.value ? Number(refresh.value.estimatedHz.toFixed(1)) : null,
    unit: refresh.value ? 'Hz' : undefined,
    tone: refresh.value ? (refresh.value.droppedFrames > 0 ? 'warning' : 'success') : 'neutral',
  },
  {
    key: 'nearestRefresh',
    labelKey: 'tests.display.metrics.nearestRefresh',
    value: refresh.value?.nearestStandardHz ?? null,
    unit: refresh.value ? 'Hz' : undefined,
  },
  {
    key: 'frameJitterMs',
    labelKey: 'tests.display.metrics.frameJitterMs',
    value: refresh.value ? Number(refresh.value.frameJitterMs.toFixed(2)) : null,
    unit: refresh.value ? 'ms' : undefined,
    tone: refresh.value && refresh.value.frameJitterMs > 4 ? 'warning' : 'neutral',
  },
  {
    key: 'droppedFrames',
    labelKey: 'tests.display.metrics.droppedFrames',
    value: refresh.value?.droppedFrames ?? null,
    tone: dropped.value > 0 ? 'warning' : refresh.value ? 'success' : 'neutral',
  },
  {
    key: 'deadPixelDefects',
    labelKey: 'tests.display.metrics.deadPixelDefects',
    value: ranDead.value ? deadDefects.value : null,
    tone: !ranDead.value ? 'neutral' : deadDefects.value > 0 ? 'danger' : 'neutral',
  },
  {
    key: 'uniformityDefects',
    labelKey: 'tests.display.metrics.uniformityDefects',
    value: ranUniformity.value ? uniformityDefects.value : null,
    tone: !ranUniformity.value ? 'neutral' : uniformityDefects.value > 0 ? 'danger' : 'neutral',
  },
  {
    key: 'bandingVisible',
    labelKey: 'tests.display.metrics.bandingVisible',
    value: ranGradients.value ? (banding.value ? t('testLayout.yes') : t('testLayout.no')) : null,
    tone: !ranGradients.value ? 'neutral' : banding.value ? 'warning' : 'neutral',
  },
  {
    key: 'hdr',
    labelKey: 'tests.display.metrics.hdr',
    value: capability.value
      ? capability.value.dynamicRange === 'high'
        ? t('testLayout.yes')
        : t('testLayout.no')
      : null,
    tone: capability.value?.dynamicRange === 'high' ? 'success' : 'neutral',
  },
  {
    key: 'gamut',
    labelKey: 'tests.display.metrics.gamut',
    value: capability.value ? t(`tests.display.capability.${capability.value.colorGamut}`) : null,
  },
  {
    key: 'resolution',
    labelKey: 'tests.display.metrics.resolution',
    value: resolution.value,
  },
])

const details = computed(() =>
  buildDisplayDetails({
    colorsTested: 9,
    defectsFound: totalDefects.value,
    defectColors: deadDefects.value > 0 ? [activeColor.value] : [],
    refresh: refresh.value ?? undefined,
    jitter: refresh.value
      ? {
          count: refresh.value.sampleCount,
          averageMs: refresh.value.medianIntervalMs,
          standardDeviationMs: refresh.value.frameJitterMs,
          minMs: 0,
          maxMs: 0,
        }
      : undefined,
    capability: capability.value ?? undefined,
    devicePixelRatio: dpr.value,
    fullscreenSupported: fullscreenSupported.value,
    gradientBandingObserved: banding.value,
    backlightBleedObserved: uniformityDefects.value > 0,
    sharpnessDefectObserved: sharpnessDefect.value,
    resolution: resolution.value,
    hdr: capability.value?.dynamicRange === 'high',
    gamut: capability.value?.colorGamut ?? 'srgb',
  }),
)

onMounted(() => {
  const dynamicRangeHigh = window.matchMedia?.('(dynamic-range: high)').matches ?? false
  const colorGamutP3 = window.matchMedia?.('(color-gamut: p3)').matches ?? false
  const colorGamutRec2020 = window.matchMedia?.('(color-gamut: rec2020)').matches ?? false
  capability.value = displayCapabilityFromMediaQueries({
    dynamicRangeHigh,
    colorGamutP3,
    colorGamutRec2020,
  })
  dpr.value = normalizeDevicePixelRatio(window.devicePixelRatio || 1)
  screenSize.value = { width: window.screen.width, height: window.screen.height }
})
</script>

<style scoped>
/* D8: the sub-tests are the main stage now, so the module fills the stage body
   and each panel gets the full width. Text columns stay readable. */
.display {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  min-width: 0;
  /* the sticky verdict dock must never cover panel content at the end of a
     scroll, at 1440x900 or 390x844 */
  padding-bottom: var(--sp-6);
  scroll-margin-bottom: calc(var(--sp-6) * 4);
}

.tabwrap {
  min-width: 0;
  max-width: 100%;
  width: 100%;
}

.display__warning {
  min-width: 0;
  max-width: 100%;
}

.tabwrap :deep(.kit-tabs) {
  min-width: 0;
  max-width: 100%;
}

.tabwrap :deep(.kit-tabs__list) {
  max-width: 100%;
  width: 100%;
}

/* D8: the runner box is a proper 16:9 preview at the full stage width. */
.tabwrap :deep(.runner__stage) {
  width: 100%;
  aspect-ratio: 16 / 9;
  min-height: 0;
  max-height: 60vh;
}

.tabwrap :deep(.runner__grid--static) {
  height: 100%;
}

/* D8: the start button is the primary action and must stay visible above the
   sticky dock, never hidden behind it. */
.tabwrap :deep(.runner__gate) {
  scroll-margin-top: calc(var(--topbar-h) + var(--sp-4));
}

/* D8: the other panels use the extra width without stretching text lines. */
.tabwrap :deep(.panel) {
  min-width: 0;
  max-width: 80ch;
}

.tabwrap :deep(.panel__hint) {
  max-width: 80ch;
}

/* D8: the runner stage is a large black area, and the translucent verdict dock
   composited over it dropped the Fail button's label contrast to 3.73:1 in
   light theme. While this module is on screen the dock paints opaque, which
   keeps the label above 4.5:1. Scoped to this module by :has(.display) so no
   other page's dock changes. */
:global(html:has(.display) .tl__dock) {
  background: var(--color-surface-1);
}
</style>
