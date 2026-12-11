<template>
  <TestLayout
    :test-id="testId"
    :title="titleKey ? t(titleKey) : t('tests.webcam.title')"
    :details="details"
    :can-pass="canPass"
    :metrics="facing ? [] : metrics"
  >
    <template #instructions>
      {{ tx('instructions') }}
    </template>

    <template #visual>
      <!-- Phone camera modules (camera-front / camera-back): a portrait,
           one-handed UI. The desktop webcam below is unchanged. -->
      <template v-if="facing">
        <KitEmptyState
          v-if="showPermission"
          :icon="Camera"
          :title="tx('allowTitle')"
          :body="tx('allowBody')"
        >
          <template #actions>
            <KitButton variant="primary" data-testid="allow-camera-button" @click="requestAccess">
              <template #leading>
                <Camera :size="15" />
              </template>
              {{ tx('allowAction') }}
            </KitButton>
          </template>
        </KitEmptyState>

        <KitEmptyState
          v-else-if="showNoFacing"
          :icon="CameraOff"
          :title="tx('noDeviceTitle')"
          :body="tx('noDeviceBody')"
        />

        <KitCallout
          v-else-if="showError"
          tone="danger"
          :title="t('mediaErrors.' + errorKind)"
          assertive
        >
          {{ tx('reenableBody') }}
          <template #actions>
            <KitButton
              size="sm"
              variant="secondary"
              data-testid="retry-camera-button"
              @click="requestAccess"
            >
              {{ tx('tryAgain') }}
            </KitButton>
          </template>
        </KitCallout>

        <div v-else-if="hasStream" class="cam cam--phone" :class="{ 'cam--flash': flashing }">
          <video
            ref="videoRef"
            class="cam__video"
            :class="{ 'cam__video--mirror': mirror }"
            autoplay
            playsinline
            muted
            @click="onTapFocus"
          />
          <div class="cam__hud">
            <span class="cam__live" :class="{ 'cam__live--paused': frozen }">
              <span class="cam__live-dot" aria-hidden="true" />
              {{ frozen ? tx('frozenBadge') : tx('liveBadge') }}
            </span>
            <span class="cam__res">{{ liveBadge }}</span>
          </div>
          <p class="cam__prompt">{{ phonePrompt }}</p>
          <p v-if="canTapFocus" class="cam__focus-hint">{{ tx('focusHint') }}</p>
        </div>

        <canvas ref="canvasRef" class="cam__probe" aria-hidden="true" />
        <p class="cam__sr" aria-live="polite" aria-atomic="true">{{ announcement }}</p>
      </template>

      <template v-else>
        <KitEmptyState
          v-if="showPermission"
          :icon="Camera"
          :title="t('tests.webcam.allowTitle')"
          :body="t('tests.webcam.allowBody')"
        >
          <template #actions>
            <KitButton variant="primary" data-testid="allow-camera-button" @click="requestAccess">
              <template #leading>
                <Camera :size="15" />
              </template>
              {{ t('tests.webcam.allowAction') }}
            </KitButton>
          </template>
        </KitEmptyState>

        <KitEmptyState
          v-else-if="showNoDevice"
          :icon="CameraOff"
          :title="t('tests.webcam.noDeviceTitle')"
          :body="t('tests.webcam.noDeviceBody')"
        />

        <div v-else-if="hasStream" ref="frameRef" class="cam" :class="{ 'cam--flash': flashing }">
          <video
            ref="videoRef"
            class="cam__video"
            :class="{ 'cam__video--mirror': mirror }"
            autoplay
            playsinline
            muted
          />

          <div v-if="grid" class="cam__grid">
            <span class="cam__line cam__line--v1" />
            <span class="cam__line cam__line--v2" />
            <span class="cam__line cam__line--h1" />
            <span class="cam__line cam__line--h2" />
          </div>

          <div v-for="box in focusBoxes" :key="box.id" class="cam__focus" :style="box.style" />

          <div class="cam__hud">
            <span class="cam__live" :class="{ 'cam__live--paused': frozen }">
              <span class="cam__live-dot" aria-hidden="true" />
              {{ frozen ? t('tests.webcam.frozenBadge') : t('tests.webcam.liveBadge') }}
            </span>
            <span class="cam__res">{{ liveBadge }}</span>
          </div>

          <KitCallout
            v-if="coveredLens"
            class="cam__callout"
            tone="warning"
            :title="t('tests.webcam.coveredLensWarning')"
          />
          <KitCallout
            v-else-if="frozen"
            class="cam__callout"
            tone="danger"
            :title="t('tests.webcam.staticWarning')"
          />

          <div class="cam__toolbar">
            <KitButton
              variant="ghost"
              size="sm"
              icon-only
              :aria-label="t('tests.webcam.mirrorLabel')"
              :aria-pressed="mirror"
              data-testid="mirror-toggle"
              @click="mirror = !mirror"
            >
              <template #leading>
                <FlipHorizontal :size="16" />
              </template>
            </KitButton>
            <KitButton
              variant="ghost"
              size="sm"
              icon-only
              :aria-label="t('tests.webcam.gridLabel')"
              :aria-pressed="grid"
              data-testid="grid-toggle"
              @click="grid = !grid"
            >
              <template #leading>
                <Grid3x3 :size="16" />
              </template>
            </KitButton>
            <KitButton
              variant="ghost"
              size="sm"
              icon-only
              :aria-label="t('tests.webcam.peakLabel')"
              :aria-pressed="focusPeaking"
              data-testid="peaking-toggle"
              @click="focusPeaking = !focusPeaking"
            >
              <template #leading>
                <Focus :size="16" />
              </template>
            </KitButton>
            <KitButton
              variant="ghost"
              size="sm"
              icon-only
              :aria-label="t('tests.webcam.fullscreenLabel')"
              data-testid="fullscreen-button"
              @click="toggleFullscreen"
            >
              <template #leading>
                <Maximize :size="16" />
              </template>
            </KitButton>
          </div>
        </div>

        <KitCallout v-if="showError" tone="danger" :title="t('mediaErrors.' + errorKind)" assertive>
          {{ t('tests.webcam.reenableBody') }}
          <template #actions>
            <KitButton
              size="sm"
              variant="secondary"
              data-testid="retry-camera-button"
              @click="requestAccess"
            >
              {{ t('tests.webcam.tryAgain') }}
            </KitButton>
          </template>
        </KitCallout>

        <canvas ref="canvasRef" class="cam__probe" aria-hidden="true" />

        <p class="cam__sr" aria-live="polite" aria-atomic="true">
          {{ announcement }}
        </p>
      </template>
    </template>

    <template #controls>
      <!-- Phone: a big snapshot button plus, on the back camera, a list of the
           physical lenses to try. -->
      <template v-if="facing">
        <KitButton
          variant="secondary"
          size="sm"
          :aria-label="snapshotLabel"
          :disabled="!hasStream"
          data-testid="snapshot-button"
          @click="captureSnapshot"
        >
          <template #leading>
            <Camera :size="16" />
          </template>
          {{ tx('snapshotButton') }}
        </KitButton>
        <KitSelect
          v-if="showLensPicker"
          :model-value="selectedDeviceId"
          :options="lensOptions"
          :label="tx('deviceLabel')"
          :hint="tx('testedHint')"
          data-testid="camera-select"
          @update:model-value="onDeviceChange"
        />
        <!-- Phone snapshot preview: the aside is desktop-only, so the phone
             gets a compact preview with Download and Discard here. -->
        <section v-if="snapshotUrl" class="surface cam__card cam__card--phone">
          <img class="cam__thumb" :src="snapshotUrl" :alt="tx('snapshotAlt')" />
          <div class="cam__card-actions">
            <KitButton
              variant="secondary"
              size="sm"
              data-testid="snapshot-download"
              @click="downloadSnapshot"
            >
              <template #leading>
                <Download :size="14" />
              </template>
              {{ tx('downloadLabel') }}
            </KitButton>
            <KitButton
              variant="ghost"
              size="sm"
              data-testid="snapshot-discard"
              @click="discardSnapshot"
            >
              {{ tx('discardLabel') }}
            </KitButton>
          </div>
        </section>
      </template>

      <template v-else>
        <!-- W4: the snapshot control is always present; before the stream runs it
           is disabled and its accessible name carries the reason. -->
        <KitButton
          variant="secondary"
          size="sm"
          :aria-label="snapshotLabel"
          :disabled="!hasStream"
          data-testid="snapshot-button"
          @click="captureSnapshot"
        >
          <template #leading>
            <Camera :size="16" />
          </template>
          {{ t('tests.webcam.snapshotButton') }}
        </KitButton>
        <KitSelect
          :model-value="selectedDeviceId"
          :options="deviceOptions"
          :label="t('tests.webcam.deviceLabel')"
          :hint="deviceHint"
          :disabled="deviceSelectDisabled"
          data-testid="camera-select"
          @update:model-value="onDeviceChange"
        />
        <KitSegmented
          :model-value="presetIndex"
          :options="presetOptions"
          :label="t('tests.webcam.resolutionRequestLabel')"
          @update:model-value="onPresetChange"
        />
      </template>
    </template>

    <template v-if="!facing" #aside>
      <section v-if="snapshotUrl" class="surface cam__card">
        <h2 class="cam__card-title">
          {{ t('tests.webcam.snapshotTitle') }}
        </h2>
        <img class="cam__thumb" :src="snapshotUrl" :alt="t('tests.webcam.snapshotAlt')" />
        <div class="cam__card-actions">
          <KitButton
            variant="secondary"
            size="sm"
            data-testid="snapshot-download"
            @click="downloadSnapshot"
          >
            <template #leading>
              <Download :size="14" />
            </template>
            {{ t('tests.webcam.downloadLabel') }}
          </KitButton>
          <KitButton
            variant="ghost"
            size="sm"
            data-testid="snapshot-discard"
            @click="discardSnapshot"
          >
            {{ t('tests.webcam.discardLabel') }}
          </KitButton>
        </div>
      </section>

      <section class="surface cam__card">
        <h2 class="cam__card-title">
          {{ t('tests.webcam.analysisTitle') }}
        </h2>
        <dl class="cam__analysis">
          <div class="cam__analysis-row">
            <dt>{{ t('tests.webcam.brightnessLabel') }}</dt>
            <dd>
              <KitMeter
                :value="brightness"
                :min="0"
                :max="100"
                :zones="brightnessZones"
                height="sm"
                :label="t('tests.webcam.brightnessLabel')"
              />
            </dd>
          </div>
          <div class="cam__analysis-row">
            <dt>{{ t('tests.webcam.sharpnessLabel') }}</dt>
            <dd>
              <KitMeter
                :value="sharpness"
                :min="0"
                :max="100"
                height="sm"
                :label="t('tests.webcam.sharpnessLabel')"
              />
            </dd>
          </div>
        </dl>
        <p class="cam__hint">
          {{ t('tests.webcam.analysisHint') }}
        </p>
      </section>

      <section class="surface cam__card">
        <h2 class="cam__card-title">
          {{ t('tests.webcam.rangesTitle') }}
        </h2>
        <p v-if="!hasStream" class="cam__hint">
          {{ t('tests.webcam.rangesAfterAccess') }}
        </p>
        <p v-else-if="!hasCapabilities" class="cam__hint">
          {{ t('tests.webcam.noCapabilities') }}
        </p>
        <ul v-else class="cam__ranges">
          <li>{{ t('tests.webcam.widthRange') }} {{ rangeText(capabilities?.width) }}</li>
          <li>{{ t('tests.webcam.heightRange') }} {{ rangeText(capabilities?.height) }}</li>
          <li>{{ t('tests.webcam.frameRateRange') }} {{ rangeText(capabilities?.frameRate) }}</li>
        </ul>
        <p v-if="hasStream" class="cam__hint">
          {{ t('tests.webcam.grantedHint', { size: grantedText }) }}
        </p>
      </section>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Camera,
  CameraOff,
  Download,
  FlipHorizontal,
  Focus,
  Grid3x3,
  Maximize,
} from 'lucide-vue-next'
import TestLayout from '@/ui/TestLayout.vue'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import KitEmptyState from '@/ui/kit/KitEmptyState.vue'
import KitMeter from '@/ui/kit/KitMeter.vue'
import KitSegmented from '@/ui/kit/KitSegmented.vue'
import KitSelect from '@/ui/kit/KitSelect.vue'
import type { Metric } from '@/core/types'
import { suggest } from '@/core/results'
import { useDevices, useMediaStream } from '@/lib/media'
import type { MediaErrorKind } from '@/lib/media'
import {
  ANALYSIS_HEIGHT,
  ANALYSIS_INTERVAL_MS,
  ANALYSIS_WIDTH,
  RESOLUTION_PRESETS,
  brightnessPercent,
  createFreezeState,
  deviceFacing,
  estimateFps,
  evaluateWebcamVerdict,
  facingMismatch,
  facingModeConstraint,
  formatLiveBadge,
  frameDifference,
  freezeReducer,
  isCoveredLens,
  isFrameStalled,
  luminanceStats,
  resolutionIdeal,
  sharpnessStats,
  snapshotFilename,
} from './logic'
import type { ExtendedConstraintSet, FacingMode, FreezeState, LuminanceStats } from './logic'

const props = defineProps<{
  /** The camera side; undefined keeps the desktop webcam behaviour exactly. */
  facing?: FacingMode
  /** Results-store id; defaults to the desktop 'webcam'. */
  testId?: string
  titleKey?: string
}>()

const testId = props.testId ?? 'webcam'
const ns = `tests.${testId}`
const { t } = useI18n()
// Locale lookup scoped to this module's namespace, so the same engine serves
// webcam (tests.webcam.*) and the phone camera modules (tests.camera-front.*).
const tx = (key: string, params: Record<string, unknown> = {}): string => t(`${ns}.${key}`, params)
const devices = useDevices('videoinput')
const media = useMediaStream()

const videoRef = ref<HTMLVideoElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const frameRef = ref<HTMLElement | null>(null)
const selectedDeviceId = ref('')
const errorKind = ref<MediaErrorKind | null>(null)
const started = ref(false)
// The front camera mirrors by default (a selfie view); the back camera and the
// desktop webcam do not.
const mirror = ref(props.facing === 'user')
const grid = ref(false)
const focusPeaking = ref(false)
const flashing = ref(false)
const presetIndex = ref('0')

const settings = ref<MediaTrackSettings | null>(null)
const capabilities = ref<MediaTrackCapabilities | null>(null)
// Phone camera: the back camera can expose several physical lenses; track
// which device ids the tester has actually tried.
const testedDeviceIds = ref<string[]>([])
// Tap-to-focus: only offered where the track reports a focusMode we can drive.
const focusModes = computed<string[]>(() => {
  const fm = (capabilities.value as { focusMode?: unknown } | null)?.focusMode
  return Array.isArray(fm) ? fm.filter((m): m is string => typeof m === 'string') : []
})
// Tap-to-focus sends a single-shot focus command, so only a track that
// advertises 'single-shot' can honour a tap; 'manual' alone is silently
// rejected by the browser, so it must not enable the hint.
const canTapFocus = computed(() => focusModes.value.includes('single-shot'))
const measuredFps = ref(0)
const brightness = ref(0)
const sharpness = ref(0)
const frozen = ref(false)
const coveredLens = ref(false)
const frameStalled = ref(false)
const snapshotUrl = ref<string | null>(null)
const announcement = ref('')
const focusBoxes = ref<Array<{ id: number; style: Record<string, string> }>>([])

const timestamps: number[] = []
// R16: the luminance spread of the frame being analysed. A ref, not a plain
// let, so the `details` computed recomputes as frames arrive.
const luminanceVariance = ref(0)
let previousFrame: Uint8ClampedArray | null = null
let freeze: FreezeState = createFreezeState()
let rVfcId = 0
let rafId = 0
let running = false
let disposed = false
let measuredVideo: HTMLVideoElement | null = null
let lastAnalysis = 0
let lastAnnounce = 0
let flashTimer = 0
let boxSeed = 0

// Phone lens picker (camera-back only): filter enumerated video inputs to the
// back lenses, and mark each tried lens in its label. The front module never
// shows a picker, so camera-front cannot switch to a back lens.
const backLenses = computed(() => devices.devices.value.filter((d) => deviceFacing(d) !== 'user'))
const showLensPicker = computed(
  () => !!props.facing && props.facing !== 'user' && backLenses.value.length >= 2,
)
const lensOptions = computed(() =>
  backLenses.value.map((device, index) => {
    const tried = testedDeviceIds.value.includes(device.deviceId)
    const base = device.label || `${tx('deviceLabel')} ${index + 1}`
    return {
      value: device.deviceId,
      label: tried ? `✓ ${base}` : base,
    }
  }),
)

const deviceOptions = computed(() => {
  const list = devices.devices.value
  // P2: before permission there are no labels to show, so the select would
  // render blank; the disabled "Default camera" option names the state instead.
  if (list.length === 0) return [{ value: '', label: t('tests.webcam.defaultDevice') }]
  return list.map((device, index) => ({
    value: device.deviceId,
    // W2: an enumerated device with no label still reads "Camera 1", never blank.
    label: device.label || `${t('tests.webcam.deviceLabel')} ${index + 1}`,
  }))
})

// W2: nothing can be chosen until the devices are enumerated.
const deviceSelectDisabled = computed(() => devices.devices.value.length === 0)

const deviceHint = computed(() =>
  devices.devices.value.some((d) => d.label)
    ? t('tests.webcam.deviceHintReady')
    : t('tests.webcam.deviceHintLabels'),
)

const presetOptions = computed(() =>
  RESOLUTION_PRESETS.map((preset, index) => ({
    value: String(index),
    label: preset.label === 'Auto' ? t('tests.webcam.presetAuto') : preset.label,
  })),
)

const showPermission = computed(() => !started.value && !errorKind.value)
// A missing device is an empty state, not an error: no stream, nothing to show.
const showNoDevice = computed(
  () =>
    errorKind.value === 'not-found' ||
    (started.value &&
      !errorKind.value &&
      !media.stream.value &&
      devices.devices.value.length === 0),
)
const showError = computed(() => !!errorKind.value && errorKind.value !== 'not-found')
const hasCapabilities = computed(() => capabilities.value !== null)
const hasStream = computed(() => !!media.stream.value)
// Phone: a facing camera that does not exist (or an unsatisfiable facing
// constraint) is an Unavailable empty state, not an error.
const showNoFacing = computed(
  () =>
    !!props.facing && (errorKind.value === 'not-found' || errorKind.value === 'overconstrained'),
)
const phonePrompt = computed(() => (props.facing === 'user' ? tx('promptFront') : tx('promptBack')))
// The preview mirror is a display-only selfie affordance; it must never bake
// into the saved snapshot. Only the desktop mirror toggle does that.
const mirrorSnapshot = computed(() => !props.facing && mirror.value)

// W4: the snapshot control exists before the camera starts, so its accessible
// name has to carry the reason it cannot be used yet. Scoped to the module's
// own namespace so the phone modules read their localized copy too.
const snapshotLabel = computed(() =>
  hasStream.value ? tx('snapshotButton') : tx('snapshotDisabled'),
)

const grantedText = computed(() => {
  const current = settings.value
  if (!current?.width || !current.height) return '—'
  return `${current.width}×${current.height}`
})

const liveBadge = computed(() =>
  formatLiveBadge(settings.value?.width ?? 0, settings.value?.height ?? 0, measuredFps.value),
)

const brightnessZones = [
  { from: 0, tone: 'danger' as const },
  { from: 15, tone: 'success' as const },
  { from: 90, tone: 'danger' as const },
]

const canPass = computed(
  () =>
    hasStream.value &&
    !errorKind.value &&
    measuredFps.value > 0 &&
    (settings.value?.width ?? 0) > 0 &&
    !frozen.value,
)

const metrics = computed<Metric[]>(() => {
  const current = settings.value
  const brightnessTone =
    brightness.value < 15 || brightness.value > 90
      ? 'warning'
      : brightness.value > 0
        ? 'success'
        : 'neutral'
  const fpsTone =
    measuredFps.value <= 0
      ? 'neutral'
      : measuredFps.value >= 24
        ? 'success'
        : measuredFps.value >= 15
          ? 'warning'
          : 'danger'
  const sharpnessTone =
    !started.value || sharpness.value <= 0
      ? 'neutral'
      : sharpness.value >= 40
        ? 'success'
        : sharpness.value >= 15
          ? 'warning'
          : 'neutral'
  return [
    {
      key: 'resolution',
      labelKey: 'tests.webcam.metrics.resolution',
      value: current?.width && current.height ? `${current.width}×${current.height}` : null,
      tone: 'neutral',
    },
    {
      key: 'measuredFps',
      labelKey: 'tests.webcam.metrics.measuredFps',
      value: measuredFps.value > 0 ? Number(measuredFps.value.toFixed(1)) : null,
      unit: measuredFps.value > 0 ? 'fps' : undefined,
      tone: fpsTone,
    },
    {
      key: 'reportedFps',
      labelKey: 'tests.webcam.metrics.reportedFps',
      value: current?.frameRate ? Number(current.frameRate.toFixed(1)) : null,
      unit: current?.frameRate ? 'fps' : undefined,
      tone: 'neutral',
    },
    {
      key: 'aspectRatio',
      labelKey: 'tests.webcam.metrics.aspectRatio',
      value: current?.aspectRatio ? Number(current.aspectRatio.toFixed(2)) : null,
      tone: 'neutral',
    },
    {
      key: 'brightness',
      labelKey: 'tests.webcam.metrics.brightness',
      value: started.value ? Number(brightness.value.toFixed(1)) : null,
      unit: started.value ? '%' : undefined,
      tone: !started.value ? 'neutral' : brightnessTone,
    },
    {
      key: 'sharpness',
      labelKey: 'tests.webcam.metrics.sharpness',
      value: started.value ? Math.round(sharpness.value) : null,
      tone: sharpnessTone,
    },
    {
      key: 'facingMode',
      labelKey: 'tests.webcam.metrics.facingMode',
      value: current?.facingMode || null,
      tone: 'neutral',
    },
    {
      key: 'deviceCount',
      labelKey: 'tests.webcam.metrics.deviceCount',
      value: devices.devices.value.length,
      tone: 'neutral',
    },
  ]
})

const details = computed(() => ({
  width: settings.value?.width ?? 0,
  height: settings.value?.height ?? 0,
  frameRate: settings.value?.frameRate ?? 0,
  measuredFps: Number(measuredFps.value.toFixed(2)),
  aspectRatio: settings.value?.aspectRatio ?? 0,
  facingMode: settings.value?.facingMode ?? '',
  deviceId: settings.value?.deviceId ?? '',
  groupId: settings.value?.groupId ?? '',
  capabilitiesWidthMin: rangeMin(capabilities.value?.width),
  capabilitiesWidthMax: rangeMax(capabilities.value?.width),
  capabilitiesHeightMin: rangeMin(capabilities.value?.height),
  capabilitiesHeightMax: rangeMax(capabilities.value?.height),
  capabilitiesFrameRateMin: rangeMin(capabilities.value?.frameRate),
  capabilitiesFrameRateMax: rangeMax(capabilities.value?.frameRate),
  mirrored: mirror.value,
  luminanceMean: Number((brightness.value * 2.55).toFixed(2)),
  // R16: the real per-frame luminance spread, not a constant. This is the
  // variance of the pixel luminance inside the analysed frame — the same
  // quantity as `luminanceMean`'s spread — not the variance of the
  // frame-to-frame differences, which is a different measurement.
  luminanceVariance: Number(luminanceVariance.value.toFixed(4)),
  coveredLens: coveredLens.value,
  frameStalled: frameStalled.value,
  staticFrame: frozen.value,
  frozenFrame: frozen.value,
  snapshotCaptured: snapshotUrl.value !== null,
  brightness: Number(brightness.value.toFixed(1)),
  sharpness: Math.round(sharpness.value),
  // testedDevices is a phone-camera concept; include it only for the facing
  // modules so the desktop webcam's details are byte-for-byte unchanged.
  ...(props.facing ? { testedDevices: testedDeviceIds.value.join(',') } : {}),
}))

function rangeMin(
  value: number | (MediaTrackConstraintSet & { min?: number }) | undefined,
): number {
  if (value && typeof value === 'object' && 'min' in value && typeof value.min === 'number') {
    return value.min
  }
  return typeof value === 'number' ? value : 0
}

function rangeMax(
  value: number | (MediaTrackConstraintSet & { max?: number }) | undefined,
): number {
  if (value && typeof value === 'object' && 'max' in value && typeof value.max === 'number') {
    return value.max
  }
  return typeof value === 'number' ? value : 0
}

function rangeText(
  value: number | (MediaTrackConstraintSet & { min?: number; max?: number }) | undefined,
): string {
  const min = rangeMin(value)
  const max = rangeMax(value)
  if (min === 0 && max === 0) return '—'
  return `${min} – ${max}`
}

function sampleFrame(): void {
  const video = videoRef.value
  const canvas = canvasRef.value
  if (!video || !canvas || video.videoWidth === 0) return
  if (canvas.width !== ANALYSIS_WIDTH) canvas.width = ANALYSIS_WIDTH
  if (canvas.height !== ANALYSIS_HEIGHT) canvas.height = ANALYSIS_HEIGHT
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return
  context.drawImage(video, 0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT)
  const data = context.getImageData(0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT).data

  const stats: LuminanceStats = luminanceStats(data)
  brightness.value = brightnessPercent(stats.mean)
  luminanceVariance.value = stats.variance
  // R16: one sharpness pass per frame; focus peaking reuses the score.
  const sharpnessScore = sharpnessStats(data, ANALYSIS_WIDTH, ANALYSIS_HEIGHT).score
  sharpness.value = sharpnessScore
  coveredLens.value = isCoveredLens(stats)

  let difference: number | null = null
  if (previousFrame) {
    difference = frameDifference(previousFrame, data)
  }
  previousFrame = data.slice()
  const focused = focusPeaking.value ? sharpnessScore : 0
  freeze = freezeReducer(freeze, difference, performance.now())
  frozen.value = freeze.frozen || isFrameStalled(timestamps, performance.now(), 2000)
  updateFocusBoxes(focused)
}

/**
 * Focus peaking: place a marker on the sharpest cell of a 4x4 grid so the
 * operator can see where the lens is actually resolving detail.
 */
function updateFocusBoxes(score: number): void {
  if (!focusPeaking.value || score <= 0) {
    if (focusBoxes.value.length > 0) focusBoxes.value = []
    return
  }
  boxSeed = (boxSeed + 1) % 997
  const cell = (boxSeed * 7 + Math.round(score)) % 16
  const col = cell % 4
  const row = Math.floor(cell / 4)
  focusBoxes.value = [
    {
      id: cell,
      style: {
        left: `${col * 25 + 4}%`,
        top: `${row * 25 + 4}%`,
        width: '17%',
        height: '17%',
      },
    },
  ]
}

function onVideoFrame(now: number, metadata?: { presentationTime?: number }): void {
  if (!running) return
  const presentationTime = metadata?.presentationTime ?? now
  timestamps.push(presentationTime)
  if (timestamps.length > 60) timestamps.shift()
  measuredFps.value = estimateFps(timestamps)
  frameStalled.value = isFrameStalled(timestamps, now, 1000)

  if (now - lastAnalysis >= ANALYSIS_INTERVAL_MS) {
    lastAnalysis = now
    sampleFrame()
    const verdict = evaluateWebcamVerdict({
      width: settings.value?.width ?? 0,
      height: settings.value?.height ?? 0,
      measuredFps: measuredFps.value,
      frozen: frozen.value,
      brightness: brightness.value,
    })
    if (verdict && !props.facing) {
      const size = `${settings.value?.width ?? 0}×${settings.value?.height ?? 0}`
      const fps = String(Math.round(measuredFps.value))
      const params: Record<string, string> =
        verdict.verdict === 'pass'
          ? { size, fps }
          : verdict.reasonKey === 'tests.webcam.suggest.lowFps'
            ? { fps }
            : {}
      suggest(testId, { verdict: verdict.verdict, reasonKey: verdict.reasonKey, params })
    }
    if (now - lastAnnounce > 2000) {
      lastAnnounce = now
      announcement.value = frozen.value
        ? tx('announceFrozen')
        : tx('announceLive', { size: liveBadge.value })
    } // (i18n interpolation stays in the caller's namespace via tx)
  }

  const video = videoRef.value
  if (video && typeof video.requestVideoFrameCallback === 'function') {
    rVfcId = video.requestVideoFrameCallback(onVideoFrame)
  } else {
    rafId = requestAnimationFrame(onVideoFrame)
  }
}

function stopMeasurement(): void {
  running = false
  const video = measuredVideo
  if (video && rVfcId && typeof video.cancelVideoFrameCallback === 'function') {
    video.cancelVideoFrameCallback(rVfcId)
  }
  if (rafId) cancelAnimationFrame(rafId)
  rVfcId = 0
  rafId = 0
  measuredVideo = null
}

async function attachAndMeasure(): Promise<void> {
  const video = videoRef.value
  const stream = media.stream.value
  if (!video || !stream) return
  video.srcObject = stream
  measuredVideo = video
  try {
    await video.play()
  } catch (err) {
    console.debug('webcam: play() rejected', err)
  }

  const currentTrack = stream.getVideoTracks()[0] ?? null
  if (currentTrack) {
    settings.value = currentTrack.getSettings()
    capabilities.value = currentTrack.getCapabilities ? currentTrack.getCapabilities() : null
  }

  timestamps.length = 0
  luminanceVariance.value = 0
  previousFrame = null
  freeze = createFreezeState()
  frozen.value = false
  measuredFps.value = 0
  brightness.value = 0
  sharpness.value = 0
  running = true

  if (typeof video.requestVideoFrameCallback === 'function') {
    rVfcId = video.requestVideoFrameCallback(onVideoFrame)
  } else {
    rafId = requestAnimationFrame(onVideoFrame)
  }
}

async function startCamera(deviceId?: string): Promise<void> {
  errorKind.value = null
  stopMeasurement()
  const preset = RESOLUTION_PRESETS[Number(presetIndex.value)] ?? RESOLUTION_PRESETS[0]!
  const ideal = resolutionIdeal(preset)
  const video: MediaTrackConstraints = {
    ...ideal,
    ...facingModeConstraint(props.facing),
    ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
  }
  const result = await media.start({ video })
  if (disposed) {
    media.stop()
    stopMeasurement()
    return
  }
  if (result.error || !result.stream) {
    errorKind.value = result.error ?? 'unknown'
    started.value = true
    // A failed request owns no frames: clear the previous camera's readings so
    // nothing stale can keep Pass (or a detail) alive behind the error.
    settings.value = null
    capabilities.value = null
    measuredFps.value = 0
    frozen.value = false
    return
  }
  started.value = true
  // The <video> element only exists once the live branch has rendered.
  await nextTick()
  await attachAndMeasure()
  if (disposed) {
    media.stop()
    stopMeasurement()
    return
  }
  // Item 2: if the browser opened a different facing than requested (a
  // front-only device inside camera-back, or vice-versa), stop the stream and
  // show the Unavailable empty state — never let the wrong camera pass.
  if (props.facing) {
    const actual = (settings.value?.facingMode as FacingMode | undefined) ?? undefined
    const known = devices.devices.value.map((d) => deviceFacing(d))
    if (facingMismatch(props.facing, actual, known)) {
      media.stop()
      stopMeasurement()
      errorKind.value = 'not-found'
      // The rejected camera's readings must not survive behind the empty state.
      settings.value = null
      capabilities.value = null
      measuredFps.value = 0
      frozen.value = false
      return
    }
  }
  // Only a camera that passed the facing check counts as tested — recording
  // before the check would mark a rejected wrong-facing lens as tried.
  const testedId = settings.value?.deviceId
  if (testedId && !testedDeviceIds.value.includes(testedId)) {
    testedDeviceIds.value = [...testedDeviceIds.value, testedId]
  }
  await devices.refresh()
  if (disposed) return
  const currentDeviceId = settings.value?.deviceId
  if (currentDeviceId && !selectedDeviceId.value) selectedDeviceId.value = currentDeviceId
}

async function requestAccess(): Promise<void> {
  started.value = false
  errorKind.value = null
  await startCamera()
  await devices.refresh()
}

function onDeviceChange(value: string | number): void {
  selectedDeviceId.value = String(value)
  void startCamera(String(value))
}

/**
 * Phone tap-to-focus: ask the track to focus once. Best-effort — a track that
 * cannot focus rejects or ignores the constraint, which is not an error.
 */
async function onTapFocus(): Promise<void> {
  if (!canTapFocus.value) return
  const track = media.stream.value?.getVideoTracks()[0]
  if (!track) return
  try {
    const focus: ExtendedConstraintSet = { focusMode: 'single-shot' }
    await track.applyConstraints({ advanced: [focus] })
    announcement.value = tx('focusRequested')
  } catch (err) {
    console.debug('camera: tap-to-focus refused', err)
  }
}

function onPresetChange(value: string | number): void {
  presetIndex.value = String(value)
  void startCamera(selectedDeviceId.value || undefined)
}

function captureSnapshot(): void {
  const video = videoRef.value
  if (!video || video.videoWidth === 0) return
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  const context = canvas.getContext('2d')
  if (!context) return
  if (mirrorSnapshot.value) {
    context.save()
    context.translate(canvas.width, 0)
    context.scale(-1, 1)
    context.drawImage(video, 0, 0)
    context.restore()
  } else {
    context.drawImage(video, 0, 0)
  }
  if (snapshotUrl.value) URL.revokeObjectURL(snapshotUrl.value)
  canvas.toBlob((blob) => {
    if (!blob) return
    snapshotUrl.value = URL.createObjectURL(blob)
  }, 'image/png')
  flashing.value = true
  if (flashTimer) window.clearTimeout(flashTimer)
  flashTimer = window.setTimeout(() => {
    flashing.value = false
    flashTimer = 0
  }, 220)
}

function downloadSnapshot(): void {
  if (!snapshotUrl.value) return
  const link = document.createElement('a')
  link.href = snapshotUrl.value
  link.download = snapshotFilename()
  link.click()
}

function discardSnapshot(): void {
  if (snapshotUrl.value) URL.revokeObjectURL(snapshotUrl.value)
  snapshotUrl.value = null
}

async function toggleFullscreen(): Promise<void> {
  const element = frameRef.value
  if (!element) return
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await element.requestFullscreen()
  } catch (err) {
    console.debug('webcam: fullscreen refused', err)
  }
}

onMounted(() => {
  disposed = false
  // Access is never requested on mount: the empty state's button is the click
  // that carries the permission prompt. Devices are only enumerable after access
  // has been granted, so refresh to learn whether there is hardware at all.
  void devices.refresh()
})

onBeforeUnmount(() => {
  disposed = true
  stopMeasurement()
  media.stop()
  if (flashTimer) window.clearTimeout(flashTimer)
  if (snapshotUrl.value) URL.revokeObjectURL(snapshotUrl.value)
  suggest(testId, null)
})
</script>

<style scoped>
.cam {
  position: relative;
  width: 100%;
  max-width: 960px;
  margin: 0 auto;
  aspect-ratio: 16 / 9;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-xl);
  background: var(--color-surface-3);
  overflow: hidden;
  box-shadow: var(--shadow-2);
}
.cam__video {
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: var(--color-surface-3);
  display: block;
}
.cam__video--mirror {
  transform: scaleX(-1);
}
.cam--phone {
  aspect-ratio: 3 / 4;
  max-width: 480px;
}
.cam__prompt {
  position: absolute;
  left: 50%;
  bottom: var(--sp-4);
  transform: translateX(-50%);
  margin: 0;
  width: 88%;
  /* The prompt sits over live video, so it needs its own dark scrim with fixed
     light text; var(--color-text) would turn dark-on-dark in the light theme. */
  padding: var(--sp-2) var(--sp-3);
  border-radius: var(--radius-md);
  background: var(--color-overlay);
  backdrop-filter: blur(10px);
  text-align: center;
  font-size: var(--fs-md);
  font-weight: var(--fw-semibold);
  color: var(--color-on-accent);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}
.cam__focus-hint {
  position: absolute;
  left: 50%;
  bottom: calc(var(--sp-4) + var(--fs-md) + var(--sp-2));
  transform: translateX(-50%);
  margin: 0;
  padding: var(--sp-1) var(--sp-2);
  border-radius: var(--radius-pill);
  background: var(--color-overlay);
  color: var(--color-text-2);
  font-size: var(--fs-xs);
  white-space: nowrap;
}
.cam--flash::after {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--color-text);
  animation: cam-flash var(--dur-3) var(--ease-out);
  pointer-events: none;
}
@keyframes cam-flash {
  from {
    opacity: 0.85;
  }
  to {
    opacity: 0;
  }
}
.cam__grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.cam__line {
  position: absolute;
  background: var(--color-text);
  opacity: 0.28;
}
.cam__line--v1,
.cam__line--v2 {
  top: 0;
  bottom: 0;
  width: 1px;
}
.cam__line--v1 {
  left: 33.33%;
}
.cam__line--v2 {
  left: 66.66%;
}
.cam__line--h1,
.cam__line--h2 {
  left: 0;
  right: 0;
  height: 1px;
}
.cam__line--h1 {
  top: 33.33%;
}
.cam__line--h2 {
  top: 66.66%;
}
.cam__focus {
  position: absolute;
  border: 1px solid var(--color-accent);
  border-radius: var(--radius-xs);
  box-shadow: 0 0 0 4px var(--color-accent-soft);
}
.cam__hud {
  position: absolute;
  top: var(--sp-3);
  left: var(--sp-3);
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  padding: var(--sp-1) var(--sp-2-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: var(--color-overlay);
  backdrop-filter: blur(10px);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  letter-spacing: var(--ls-wide);
  text-transform: uppercase;
}
.cam__live {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1-5);
  color: var(--color-success);
}
.cam__live--paused {
  color: var(--color-danger);
}
.cam__live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 0 3px var(--color-success-soft);
  animation: cam-pulse 1.6s var(--ease-in-out) infinite;
}
.cam__live--paused .cam__live-dot {
  animation: none;
}
@keyframes cam-pulse {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.45;
    transform: scale(0.82);
  }
}
.cam__res {
  color: var(--color-text-2);
  text-transform: none;
  letter-spacing: 0;
}
.cam__callout {
  position: absolute;
  top: var(--sp-3);
  right: var(--sp-3);
  max-width: 260px;
}
.cam__toolbar {
  position: absolute;
  left: 50%;
  bottom: var(--sp-3);
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: var(--sp-1);
  padding: var(--sp-1);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: var(--color-overlay);
  backdrop-filter: blur(14px) saturate(140%);
  box-shadow: var(--shadow-2);
}
.cam__toolbar :deep(.kit-button) {
  color: var(--color-text);
  border-radius: var(--radius-pill);
}
.cam__toolbar :deep(.kit-button:hover) {
  background: var(--color-surface-3);
}
.cam__toolbar :deep(.kit-button[aria-pressed='true']) {
  background: var(--color-accent);
  color: var(--color-on-accent);
  box-shadow: 0 0 0 4px var(--color-accent-soft);
}
.cam__probe {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}
.cam__card {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  /* W5: the default card padding plus the layout's own bottom gap pushed the
     1440×900 page 3px past the viewport, so the last card sits tighter. */
  padding: var(--sp-3) var(--sp-4) var(--sp-2);
}
.cam__card-title {
  margin: 0;
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--color-text);
}
.cam__card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.cam__thumb {
  display: block;
  width: 100%;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface-2);
}
.cam__analysis {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  margin: 0;
}
.cam__analysis-row {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
}
.cam__analysis-row dt {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.cam__analysis-row dd {
  margin: 0;
}
.cam__hint {
  margin: 0;
  font-size: var(--fs-xs);
  color: var(--color-text-3);
  line-height: var(--lh-snug);
}
.cam__ranges {
  margin: 0;
  padding-left: var(--sp-4);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  color: var(--color-text-2);
  line-height: var(--lh-normal);
}
.cam__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
@media (prefers-reduced-motion: reduce) {
  .cam--flash::after {
    animation: none;
    display: none;
  }
  .cam__live-dot {
    animation: none;
  }
}
</style>
