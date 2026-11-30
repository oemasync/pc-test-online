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
      <div class="stage">
        <div
          class="stage__glow"
          aria-hidden="true"
        />
        <div class="stage__preview">
          <div
            class="preview"
            role="img"
            :aria-label="previewLabel"
          >
            <!-- Refresh rate: the live moving-bar motion test, so the tile is
                 never an empty box. Under reduced motion it becomes a note. -->
            <div
              v-if="tab === 'refresh'"
              class="preview__motion"
              data-testid="preview-motion"
            >
              <div
                v-if="!reduced"
                class="preview__track"
              >
                <span class="preview__bar" />
              </div>
              <p
                v-else
                class="preview__note"
                data-testid="preview-motion-hidden"
              >
                {{ t('tests.display.refresh.motionHidden') }}
              </p>
            </div>
            <!-- Uniformity: black / dark grey / mid grey zones -->
            <div
              v-else-if="tab === 'uniformity'"
              class="preview__zones"
            >
              <span class="preview__zone preview__zone--black" />
              <span class="preview__zone preview__zone--dark" />
              <span class="preview__zone preview__zone--mid" />
            </div>
            <!-- Gradients: greyscale ramp beside the 32-band step -->
            <div
              v-else-if="tab === 'gradients'"
              class="preview__ramps"
            >
              <span class="preview__ramp" />
              <span class="preview__ramp preview__ramp--step" />
            </div>
            <!-- Sharpness: 1px checkerboard -->
            <div
              v-else-if="tab === 'sharpness'"
              class="preview__checker"
            />
            <!-- Colour & HDR: P3 red beside sRGB red -->
            <div
              v-else-if="tab === 'colour'"
              class="preview__swatches"
            >
              <span class="preview__swatch preview__swatch--srgb" />
              <span class="preview__swatch preview__swatch--p3" />
            </div>
            <!-- Dead pixels: the solid colour under test -->
            <div
              v-else
              class="preview__solid"
              :style="{ background: activeColorValue }"
            />
          </div>
          <span class="stage__chip">{{ activeName }}</span>
        </div>
        <div class="stage__readout">
          <span class="stage__chip stage__chip--muted">{{ resolution }}</span>
          <span
            class="stage__chip stage__chip--muted"
            data-testid="display-refresh-chip"
          >{{ refreshChip }}</span>
          <span
            class="stage__chip"
            :class="defectChipClass"
          >{{ defectChip }}</span>
        </div>
      </div>
    </template>

    <template #controls>
      <div
        v-if="!acknowledged"
        class="display__warning"
        data-testid="photosensitivity-warning"
      >
        <KitCallout
          tone="warning"
          :title="t('tests.display.warningTitle')"
        >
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
        <KitTabs
          v-model="tab"
          :tabs="tabs"
          :label="t('tests.display.subtabsLabel')"
        >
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
            <CapabilityPanel
              v-else
              @update:capability="capability = $event"
            />
          </template>
        </KitTabs>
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
import { useReducedMotion } from '@/lib/useReducedMotion'
import {
    buildDisplayDetails,
    colorAt,
    displayCapabilityFromMediaQueries,
    formatRefresh,
    normalizeDevicePixelRatio,
} from './logic'
import type { DisplayCapability, DisplayColor, RefreshRateEstimate } from './logic'
import type { Metric, Suggestion } from '@/core/types'
import { suggest } from '@/core/results'

type TabKey = 'dead' | 'uniformity' | 'gradients' | 'sharpness' | 'refresh' | 'colour'

const { t, acknowledged, acknowledge } = useDisplayWarning()
const { reduced } = useReducedMotion()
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

const activeIndex = ref(0)
const activeColor = computed<DisplayColor>(() => colorAt(activeIndex.value))
const activeColorValue = computed(() => activeColor.value.value)
const activeName = computed(() => {
    switch (tab.value) {
        case 'dead':
            return t(`tests.display.deadPixels.${activeColor.value.name}`)
        case 'uniformity':
            return t('tests.display.uniformity.black')
        case 'gradients':
            return t('tests.display.gradient.grayscale')
        case 'sharpness':
            return t('tests.display.sharpness.checkerboard')
        case 'refresh':
            return t('tests.display.refresh.title')
        default:
            return t('tests.display.colour.title')
    }
})
const previewLabel = computed(() => `${t('tests.display.previewLabel')}: ${activeName.value}`)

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

const resolution = computed(() =>
    `${screenSize.value.width}×${screenSize.value.height} @${dpr.value}x`,
)

const refreshChip = computed(() =>
    refresh.value
        ? `${formatRefresh(refresh.value.estimatedHz)} Hz · ${refresh.value.nearestStandardHz} Hz`
        : t('tests.display.refresh.notMeasured'),
)
const totalDefects = computed(
    () => deadDefects.value + uniformityDefects.value + (banding.value ? 1 : 0) + (sharpnessDefect.value ? 1 : 0),
)
// D1: a defect count is only a result once a sub-test has actually run. Until
// then the chip says "Not tested" and the readings stay dashes.
const defectChip = computed(() => {
    if (!anyTestRun.value) return t('tests.display.notTested')
    return totalDefects.value === 0
        ? t('tests.display.noDefects')
        : t('tests.display.defectCount', { count: totalDefects.value })
})
const defectChipClass = computed(() => {
    if (!anyTestRun.value) return 'stage__chip--muted'
    return totalDefects.value === 0 ? 'stage__chip--ok' : 'stage__chip--bad'
})

const canPass = computed(
    () => totalDefects.value === 0 && refresh.value !== null && capability.value !== null,
)

const viewedDead = ref(false)
const viewedUniformity = ref(false)
const viewedGradients = ref(false)
const viewedSharpness = ref(false)
// D1: a defect count is a result only once that sub-test's fullscreen pass has
// actually run. Opening a tab is not running it.
const ranDead = ref(false)
const ranUniformity = ref(false)
const ranGradients = ref(false)
const anyTestRun = computed(() => ranDead.value || ranUniformity.value || ranGradients.value)

function onRefresh(value: RefreshRateEstimate): void {
    refresh.value = value
}

function computeSuggestion(): Suggestion | null {
    const measured = refresh.value !== null && refresh.value.estimatedHz > 0
    const defects = totalDefects.value
    if (defects > 0) {
        return { verdict: 'fail', reasonKey: 'tests.display.suggestDefects', params: { count: defects } }
    }
    // 0 defects by default is not evidence: the pass needs the dead-pixel,
    // uniformity and gradient sub-tests each opened in the fullscreen runner
    // at least once, plus a completed refresh measurement.
    const ranAll = viewedDead.value && viewedUniformity.value && viewedGradients.value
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
        value: capability.value ? (capability.value.dynamicRange === 'high' ? t('testLayout.yes') : t('testLayout.no')) : null,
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

/* Mark a sub-test as seen as soon as the user opens it, so progress reflects
   coverage rather than only the results that produced a number. */
watch(tab, (value) => {
    if (value === 'dead') viewedDead.value = true
    if (value === 'uniformity') viewedUniformity.value = true
    if (value === 'gradients') viewedGradients.value = true
    if (value === 'sharpness') viewedSharpness.value = true
}, { immediate: true })
</script>

<style scoped>
.stage {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-3);
    padding: var(--sp-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface-1);
    overflow: hidden;
}

.stage__glow {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at 50% 40%, var(--color-accent-soft) 0%, transparent 62%);
    pointer-events: none;
}

.stage__preview {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-2);
    width: 100%;
}

.preview {
    display: flex;
    align-items: stretch;
    justify-content: center;
    width: min(100%, 26rem);
    height: 9rem;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-md);
    overflow: hidden;
}

.preview__solid {
    flex: 1 1 auto;
}

.preview__zones {
    display: flex;
    flex: 1 1 auto;
}

.preview__zone--black {
    background: #000000;
}

.preview__zone--dark {
    background: #1a1a1a;
}

.preview__zone--mid {
    background: #808080;
}

.preview__ramps {
    display: flex;
    flex: 1 1 auto;
}

.preview__ramp {
    flex: 1 1 50%;
    background: linear-gradient(90deg, #000000 0%, #ffffff 100%);
}

.preview__ramp--step {
    background: repeating-linear-gradient(
        90deg,
        #000000 0 3.125%,
        #ffffff 3.125% 6.25%
    );
}

.preview__checker {
    flex: 1 1 auto;
    background-image:
        repeating-linear-gradient(90deg, #ffffff 0 1px, #000000 1px 2px),
        repeating-linear-gradient(0deg, #ffffff 0 1px, #000000 1px 2px);
    background-blend-mode: difference;
}

.preview__swatches {
    display: flex;
    flex: 1 1 auto;
}

.preview__swatch {
    flex: 1 1 50%;
}

.preview__swatch--srgb {
    background: rgb(255 0 0);
}

.preview__swatch--p3 {
    background: color(display-p3 1 0 0);
}

.preview__motion {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    padding: var(--sp-2);
}

.preview__track {
    position: relative;
    width: 100%;
    height: 1.75rem;
    border-radius: var(--radius-sm);
    background: var(--color-surface-2);
    overflow: hidden;
}

.preview__bar {
    position: absolute;
    top: 4px;
    bottom: 4px;
    left: 0;
    width: 22%;
    border-radius: var(--radius-xs);
    background: var(--color-accent);
    animation: preview-slide 2s linear infinite;
}

.preview__note {
    font-size: var(--fs-2xs);
    color: var(--color-text-2);
    text-align: center;
}

@keyframes preview-slide {
    from {
        transform: translateX(-100%);
    }
    to {
        transform: translateX(460%);
    }
}

@media (prefers-reduced-motion: reduce) {
    .preview__bar {
        animation: none;
    }
}

.stage__chip {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 var(--sp-2);
    border: 1px solid var(--color-accent-line);
    border-radius: var(--radius-xs);
    background: var(--color-accent-soft);
    color: var(--color-accent-text);
    font-size: var(--fs-2xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.02em;
    text-transform: uppercase;
}

.stage__chip--muted {
    border-color: var(--color-border);
    background: var(--color-surface-2);
    color: var(--color-text-3);
}

.stage__chip--ok {
    border-color: var(--color-success-line);
    background: var(--color-success-soft);
    color: var(--color-success);
}

.stage__chip--bad {
    border-color: var(--color-danger-line);
    background: var(--color-danger-soft);
    color: var(--color-danger);
}

.stage__readout {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--sp-2);
}

.aside {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
}

.aside__head {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--color-text);
}

.aside__row {
    display: flex;
    justify-content: space-between;
    gap: var(--sp-3);
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}

.aside__value {
    font-family: var(--font-mono);
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
}

/* KitTabs sizes its list to fit-content and does not shrink as a flex item, so
   the module owns the wrapper that lets the tab strip scroll inside the
   toolbar instead of pushing the page wide. D5: the wrapper fills the toolbar
   row so the strip and the warning above it end on the same right edge. */
.tabwrap {
    min-width: 0;
    max-width: 100%;
    flex: 1 1 100%;
}

/* D5: the callout is wrapped so the testid lands on a real element; the wrapper
   has to span the toolbar like the tab strip does, or its right edge is ragged. */
.display__warning {
    min-width: 0;
    max-width: 100%;
    flex: 1 1 100%;
}

.tabwrap :deep(.kit-tabs) {
    min-width: 0;
    max-width: 100%;
}

.tabwrap :deep(.kit-tabs__list) {
    max-width: 100%;
    width: 100%;
}

.aside__note {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
</style>