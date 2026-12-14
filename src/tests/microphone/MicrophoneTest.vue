<template>
  <TestLayout
    :test-id="id"
    :title="t('tests.microphone.title')"
    :details="details"
    :can-pass="canPass"
    :metrics="metrics"
  >
    <template #instructions>
      {{ t('tests.microphone.instructions') }}
    </template>

    <template #visual>
      <KitEmptyState
        v-if="showPermission"
        :icon="Mic"
        :title="t('tests.microphone.allowTitle')"
        :body="isPhone ? t('tests.microphone.allowBodyPhone') : t('tests.microphone.allowBody')"
      >
        <template #actions>
          <KitButton
            variant="primary"
            :size="isPhone ? 'lg' : 'md'"
            data-testid="allow-mic-button"
            @click="requestAccess"
          >
            <template #leading>
              <Mic :size="isPhone ? 18 : 15" />
            </template>
            {{ t('tests.microphone.allowAction') }}
          </KitButton>
        </template>
      </KitEmptyState>

      <KitEmptyState
        v-else-if="showNoDevice"
        :icon="MicOff"
        :title="t('tests.microphone.noDeviceTitle')"
        :body="t('tests.microphone.noDeviceBody')"
      />

      <div v-else class="mic">
        <LevelMeter
          :dbfs="dbfs"
          :peak-dbfs="peakDbfs"
          :noise-floor-dbfs="noiseFloorDbfs"
          :clip-events="clipEvents"
        />

        <div class="mic__scope">
          <KitSegmented
            v-if="!isPhone"
            :model-value="mode"
            :options="modeOptions"
            :label="t('tests.microphone.viewLabel')"
            size="sm"
            @update:model-value="onModeChange"
          />
          <ScopeView :analyser="analyser" :mode="mode" :sample-rate="sampleRate" />
        </div>
      </div>

      <KitCallout v-if="errorKind" tone="danger" :title="t('mediaErrors.' + errorKind)" assertive>
        {{ t('tests.microphone.reenableBody') }}
        <template #actions>
          <KitButton
            size="sm"
            variant="secondary"
            data-testid="retry-mic-button"
            @click="requestAccess"
          >
            {{ t('tests.microphone.tryAgain') }}
          </KitButton>
        </template>
      </KitCallout>

      <KitCallout v-if="silent" tone="warning" :title="t('tests.microphone.silentTitle')">
        {{ t('tests.microphone.silentBody') }}
      </KitCallout>

      <p class="mic__sr" aria-live="polite" aria-atomic="true">
        {{ announcement }}
      </p>
    </template>

    <template #controls>
      <div class="mic__controls" :class="{ 'mic__controls--touch': isPhone }">
        <KitSelect
          :model-value="selectedDeviceId"
          :options="deviceOptions"
          :label="t('tests.microphone.deviceLabel')"
          @update:model-value="onDeviceChange"
        />
        <div class="mic__switches">
          <KitSwitch
            :model-value="echoCancellation"
            :label="t('tests.microphone.echoCancellation')"
            @update:model-value="onConstraintChange('echo', $event)"
          />
          <KitSwitch
            :model-value="noiseSuppression"
            :label="t('tests.microphone.noiseSuppression')"
            @update:model-value="onConstraintChange('noise', $event)"
          />
          <KitSwitch
            :model-value="autoGainControl"
            :label="t('tests.microphone.autoGainControl')"
            @update:model-value="onConstraintChange('agc', $event)"
          />
        </div>
        <Recorder
          ref="recorderRef"
          :stream="stream"
          :touch-first="isPhone"
          @recorded="onRecorded"
        />
      </div>
    </template>

    <template #aside>
      <section class="surface mic__card">
        <h2 class="mic__card-title">
          {{ t('tests.microphone.appliedTitle') }}
        </h2>
        <div class="mic__badges">
          <template v-if="hasTrack">
            <KitBadge :tone="appliedEcho ? 'accent' : 'neutral'" size="sm">
              EC {{ appliedEcho ? t('testLayout.yes') : t('testLayout.no') }}
            </KitBadge>
            <KitBadge :tone="appliedNoise ? 'accent' : 'neutral'" size="sm">
              NS {{ appliedNoise ? t('testLayout.yes') : t('testLayout.no') }}
            </KitBadge>
            <KitBadge :tone="appliedAgc ? 'accent' : 'neutral'" size="sm">
              AGC {{ appliedAgc ? t('testLayout.yes') : t('testLayout.no') }}
            </KitBadge>
          </template>
          <!-- M1: before a track exists there are no granted settings to report,
               so the card says so instead of printing three "No" badges. -->
          <span v-else class="mic__applied-empty">{{ t('tests.microphone.appliedPending') }}</span>
        </div>
        <p class="mic__hint">
          {{ t('tests.microphone.appliedHint') }}
        </p>
      </section>

      <section class="surface mic__card">
        <h2 class="mic__card-title">
          {{ t('tests.microphone.tipsTitle') }}
        </h2>
        <ul class="mic__tips">
          <li>{{ t('tests.microphone.tipSpeak') }}</li>
          <li>{{ t('tests.microphone.tipClipping') }}</li>
        </ul>
      </section>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Mic, MicOff } from 'lucide-vue-next'
import TestLayout from '@/ui/TestLayout.vue'
import { useDeviceProfile } from '@/ui/shell/useDeviceProfile'
import KitBadge from '@/ui/kit/KitBadge.vue'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import KitEmptyState from '@/ui/kit/KitEmptyState.vue'
import KitSegmented from '@/ui/kit/KitSegmented.vue'
import KitSelect from '@/ui/kit/KitSelect.vue'
import KitSwitch from '@/ui/kit/KitSwitch.vue'
import type { Metric } from '@/core/types'
import { suggest } from '@/core/results'
import { useDevices, useMediaStream } from '@/lib/media'
import type { MediaErrorKind } from '@/lib/media'
import { getAudioContext, resumeAudioContext } from '@/lib/audio'
import LevelMeter from './LevelMeter.vue'
import Recorder from './Recorder.vue'
import ScopeView from './ScopeView.vue'
import {
  DBFS_FLOOR,
  RMS_WINDOW_MS,
  clipEventReducer,
  computeNoiseFloor,
  computeRms,
  createClipState,
  createPeakHoldState,
  evaluateMicVerdict,
  hasClippedRun,
  isDigitalSilence,
  peakHoldReducer,
  rmsToDbfs,
  samplePeak,
} from './logic'
import type { ClipState, NoiseFloorSample, PeakHoldState, RmsWindow } from './logic'

const id = 'microphone'
const { t } = useI18n()

// M2-audio: profile via the existing API (detection + overrides), never a
// user-agent check in the module. `phone` is the narrow, touch-first layout;
// tablet keeps the desktop control set at phone width.
const { profile } = useDeviceProfile()
const isPhone = computed(() => profile.value === 'phone')

const devices = useDevices('audioinput')
const media = useMediaStream()
const stream = media.stream

type Mode = 'spectrogram' | 'spectrum' | 'waveform'

const selectedDeviceId = ref('')
const errorKind = ref<MediaErrorKind | null>(null)
const started = ref(false)

const echoCancellation = ref(true)
const noiseSuppression = ref(true)
const autoGainControl = ref(false)

const analyser = ref<AnalyserNode | null>(null)
const sourceNode = ref<MediaStreamAudioSourceNode | null>(null)
const audioContext = ref<AudioContext | null>(null)
const recorderRef = ref<{ reset: () => void } | null>(null)

const mode = ref<Mode>('spectrogram')

const dbfs = ref(DBFS_FLOOR)
const peakDbfs = ref(DBFS_FLOOR)
const noiseFloorDbfs = ref<number | null>(null)
const clipEvents = ref(0)
const silent = ref(false)
const peakSeen = ref(DBFS_FLOOR)
const hasSignal = ref(false)

const appliedEcho = ref(false)
const appliedNoise = ref(false)
const appliedAgc = ref(false)
const sampleRate = ref(0)
const channelCount = ref(0)
const latencyMs = ref<number | null>(null)
const deviceId = ref('')
const groupId = ref('')

const recorded = ref(false)
const mimeType = ref('')

const rmsHistory: RmsWindow[] = []
const noiseHistory: NoiseFloorSample[] = []

let peakState: PeakHoldState = createPeakHoldState()
let clipState: ClipState = createClipState()
let rafId = 0
let lastAnalyse = 0
let lastAnnounce = 0
let disposed = false
let timeData = new Float32Array(0)

const modeOptions = computed(() => [
  { value: 'spectrogram', label: t('tests.microphone.modeSpectrogram') },
  { value: 'spectrum', label: t('tests.microphone.modeSpectrum') },
  { value: 'waveform', label: t('tests.microphone.modeWaveform') },
])

const deviceOptions = computed(() => {
  const list = devices.devices.value
  if (list.length === 0) {
    return [{ value: '', label: t('tests.microphone.defaultDevice') }]
  }
  return list.map((device, index) => ({
    value: device.deviceId,
    label: device.label || `${t('tests.microphone.deviceLabel')} ${index + 1}`,
  }))
})

const showPermission = computed(() => !started.value && !errorKind.value)
const showNoDevice = computed(
  () => started.value && !errorKind.value && devices.devices.value.length === 0,
)

// M1: `applied*` only mean something once a live track reported its settings.
const hasTrack = computed(() => started.value && !!stream.value && channelCount.value > 0)

const announcement = ref('')

const canPass = computed(() => hasSignal.value && !silent.value)

const metrics = computed<Metric[]>(() => {
  const noiseTone =
    noiseFloorDbfs.value === null ? 'neutral' : noiseFloorDbfs.value <= -50 ? 'success' : 'warning'
  // M2: zero clip events is only meaningful once the meter has actually run.
  const clipTone = !hasTrack.value
    ? 'neutral'
    : clipEvents.value === 0
      ? 'success'
      : clipEvents.value >= 3
        ? 'danger'
        : 'warning'
  return [
    {
      key: 'level',
      labelKey: 'tests.microphone.metrics.level',
      value: dbfs.value <= DBFS_FLOOR ? null : Number(dbfs.value.toFixed(1)),
      // M3: the unit is meaningless without a value.
      unit: dbfs.value <= DBFS_FLOOR ? undefined : 'dBFS',
      tone: dbfs.value > -6 ? 'danger' : dbfs.value >= -30 ? 'success' : 'neutral',
    },
    {
      key: 'peak',
      labelKey: 'tests.microphone.metrics.peak',
      value: peakDbfs.value <= DBFS_FLOOR ? null : Number(peakDbfs.value.toFixed(1)),
      unit: peakDbfs.value <= DBFS_FLOOR ? undefined : 'dBFS',
      tone: 'neutral',
    },
    {
      key: 'noiseFloor',
      labelKey: 'tests.microphone.metrics.noiseFloor',
      value: noiseFloorDbfs.value === null ? null : Number(noiseFloorDbfs.value.toFixed(1)),
      unit: noiseFloorDbfs.value === null ? undefined : 'dBFS',
      tone: noiseTone,
    },
    {
      key: 'clipEvents',
      labelKey: 'tests.microphone.metrics.clipEvents',
      value: hasTrack.value ? clipEvents.value : null,
      tone: clipTone,
    },
    {
      key: 'sampleRate',
      labelKey: 'tests.microphone.metrics.sampleRate',
      value: sampleRate.value > 0 ? sampleRate.value : null,
      unit: sampleRate.value > 0 ? 'Hz' : undefined,
      tone: 'neutral',
    },
    {
      key: 'channelCount',
      labelKey: 'tests.microphone.metrics.channelCount',
      value: channelCount.value > 0 ? channelCount.value : null,
      tone: 'neutral',
    },
    {
      key: 'latency',
      labelKey: 'tests.microphone.metrics.latency',
      value: latencyMs.value === null ? null : Number(latencyMs.value.toFixed(1)),
      unit: latencyMs.value === null ? undefined : 'ms',
      tone: 'neutral',
    },
  ]
})

const details = computed(() => ({
  dbfs: Number(dbfs.value.toFixed(2)),
  peakDbfs: Number(peakDbfs.value.toFixed(2)),
  noiseFloorDbfs:
    noiseFloorDbfs.value === null ? DBFS_FLOOR : Number(noiseFloorDbfs.value.toFixed(2)),
  clipEvents: clipEvents.value,
  silent: silent.value,
  sampleRate: sampleRate.value,
  channelCount: channelCount.value,
  latencyMs: latencyMs.value === null ? -1 : Number(latencyMs.value.toFixed(2)),
  echoCancellation: appliedEcho.value,
  noiseSuppression: appliedNoise.value,
  autoGainControl: appliedAgc.value,
  deviceId: deviceId.value,
  groupId: groupId.value,
  recorded: recorded.value,
  mimeType: mimeType.value,
  view: mode.value,
}))

function onModeChange(value: string | number): void {
  mode.value = value === 'spectrum' || value === 'waveform' ? value : 'spectrogram'
}

function teardownGraph(): void {
  if (sourceNode.value) {
    try {
      sourceNode.value.disconnect()
    } catch (err) {
      if (!(err instanceof DOMException) || err.name !== 'InvalidStateError') {
        console.debug('microphone: source disconnect failed', err)
      }
    }
    sourceNode.value = null
  }
  if (analyser.value) {
    try {
      analyser.value.disconnect()
    } catch (err) {
      if (!(err instanceof DOMException) || err.name !== 'InvalidStateError') {
        console.debug('microphone: analyser disconnect failed', err)
      }
    }
    analyser.value = null
  }
}

function readLatency(ctx: AudioContext): number | null {
  const base =
    typeof ctx.baseLatency === 'number' && Number.isFinite(ctx.baseLatency) ? ctx.baseLatency : 0
  const outputWindow = ctx as AudioContext & { outputLatency?: number }
  const output =
    typeof outputWindow.outputLatency === 'number' && Number.isFinite(outputWindow.outputLatency)
      ? outputWindow.outputLatency
      : 0
  const total = (base + output) * 1000
  return total > 0 ? total : null
}

function buildGraph(s: MediaStream): void {
  const ctx = getAudioContext()
  audioContext.value = ctx
  if (!ctx) return
  resumeAudioContext().catch(() => undefined)
  latencyMs.value = readLatency(ctx)
  const node = ctx.createAnalyser()
  node.fftSize = 2048
  node.smoothingTimeConstant = 0.6
  analyser.value = node
  const src = ctx.createMediaStreamSource(s)
  sourceNode.value = src
  src.connect(node)
}

function resetMeters(): void {
  dbfs.value = DBFS_FLOOR
  peakDbfs.value = DBFS_FLOOR
  peakSeen.value = DBFS_FLOOR
  noiseFloorDbfs.value = null
  clipEvents.value = 0
  silent.value = false
  hasSignal.value = false
  peakState = createPeakHoldState()
  clipState = createClipState()
  rmsHistory.length = 0
  noiseHistory.length = 0
  lastAnalyse = 0
  suggest(id, null)
}

async function startStream(): Promise<void> {
  errorKind.value = null
  teardownGraph()
  const constraints: MediaStreamConstraints = {
    audio: {
      deviceId: selectedDeviceId.value ? { exact: selectedDeviceId.value } : undefined,
      echoCancellation: echoCancellation.value,
      noiseSuppression: noiseSuppression.value,
      autoGainControl: autoGainControl.value,
    },
  }
  const result = await media.start(constraints)
  if (disposed) {
    media.stop()
    teardownGraph()
    return
  }
  if (result.error || !result.stream) {
    errorKind.value = result.error ?? 'unknown'
    started.value = true
    return
  }
  started.value = true
  const track = result.stream.getAudioTracks()[0]
  if (track) {
    const settings = track.getSettings()
    appliedEcho.value = Boolean(settings.echoCancellation)
    appliedNoise.value = Boolean(settings.noiseSuppression)
    appliedAgc.value = Boolean(settings.autoGainControl)
    sampleRate.value = Number(settings.sampleRate ?? 0)
    channelCount.value = Number(settings.channelCount ?? 0)
    deviceId.value = String(settings.deviceId ?? selectedDeviceId.value ?? '')
    groupId.value = String(settings.groupId ?? '')
  }
  buildGraph(result.stream)
  resetMeters()
}

async function requestAccess(): Promise<void> {
  started.value = false
  errorKind.value = null
  await startStream()
  await devices.refresh()
}

function onDeviceChange(value: string | number): void {
  selectedDeviceId.value = String(value)
  recorderRef.value?.reset()
  startStream().catch(() => undefined)
}

// M2-audio: the profile can switch live (?device= / the shell switch). On a
// phone the visualisation picker is hidden, so pin the mode back to the
// default the phone shows; leaving the phone never changes the mode.
watch(isPhone, (phone) => {
  if (phone) mode.value = 'spectrogram'
})

function onConstraintChange(which: 'echo' | 'noise' | 'agc', value: boolean): void {
  if (which === 'echo') echoCancellation.value = value
  else if (which === 'noise') noiseSuppression.value = value
  else autoGainControl.value = value
  recorderRef.value?.reset()
  startStream().catch(() => undefined)
}

function onRecorded(type: string): void {
  recorded.value = true
  mimeType.value = type
}

function analyse(now: number): void {
  rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(analyse) : 0
  const node = analyser.value
  if (!node || document.hidden) return
  // ~4 Hz is plenty for a level readout and keeps the main thread free.
  if (now - lastAnalyse < RMS_WINDOW_MS) return
  lastAnalyse = now

  if (timeData.length !== node.fftSize) timeData = new Float32Array(node.fftSize)
  node.getFloatTimeDomainData(timeData)

  const rms = computeRms(timeData)
  const levelDb = rmsToDbfs(rms)
  dbfs.value = levelDb

  // Peak is the real sample ceiling, not the RMS: an RMS-derived peak sits
  // ~9 dB low and can read harmless while the block is clipping.
  const peakDb = rmsToDbfs(samplePeak(timeData))
  peakState = peakHoldReducer(peakState, peakDb, now)
  peakDbfs.value = peakState.peak
  if (peakDb > peakSeen.value) peakSeen.value = peakDb
  if (levelDb > -60) hasSignal.value = true

  clipState = clipEventReducer(clipState, hasClippedRun(timeData), now)
  clipEvents.value = clipState.events

  noiseHistory.push({ t: now, dbfs: levelDb })
  while (noiseHistory.length > 0 && now - (noiseHistory[0] as NoiseFloorSample).t > 10_000) {
    noiseHistory.shift()
  }
  noiseFloorDbfs.value = computeNoiseFloor(noiseHistory, now).dbfs

  rmsHistory.push({ t: now, rms: isDigitalSilence(timeData) ? 0 : rms })
  while (rmsHistory.length > 0 && now - (rmsHistory[0] as RmsWindow).t > 3000) {
    rmsHistory.shift()
  }
  silent.value = isSilentNow()

  const verdict = evaluateMicVerdict({
    peakDbfs: peakSeen.value,
    noiseFloorDbfs: noiseFloorDbfs.value,
    clipEvents: clipEvents.value,
    hasSignal: hasSignal.value,
  })
  if (verdict && verdict.verdict === 'pass') {
    suggest(id, {
      verdict: 'pass',
      reasonKey: verdict.reasonKey ?? 'tests.microphone.suggest.signalOk',
    })
  } else if (verdict && verdict.verdict === 'warning') {
    suggest(id, {
      verdict: 'fail',
      reasonKey: verdict.reasonKey ?? 'tests.microphone.suggest.quiet',
    })
  }

  if (now - lastAnnounce > 2000) {
    lastAnnounce = now
    if (silent.value) announcement.value = t('tests.microphone.announceSilent')
    else if (clipEvents.value > 0) {
      announcement.value = t('tests.microphone.announceClipping', { count: clipEvents.value })
    } else if (hasSignal.value) announcement.value = t('tests.microphone.announceSignal')
  }
}

function isSilentNow(): boolean {
  if (rmsHistory.length === 0) return false
  const last = rmsHistory[rmsHistory.length - 1] as RmsWindow
  if (last.rms > 1e-6) return false
  let firstIndex = rmsHistory.length - 1
  while (firstIndex > 0) {
    const prev = rmsHistory[firstIndex - 1] as RmsWindow
    if (prev.rms > 1e-6) break
    firstIndex -= 1
  }
  const first = rmsHistory[firstIndex] as RmsWindow
  return last.t - first.t >= 2000
}

onMounted(async () => {
  disposed = false
  // Access is never requested on mount: the empty state's button is the click
  // that carries the permission prompt. Refresh only to learn whether there is
  // an input at all.
  await devices.refresh()
  if (disposed) return
  if (devices.devices.value.length > 0 && !selectedDeviceId.value) {
    selectedDeviceId.value = devices.devices.value[0]?.deviceId ?? ''
  }
  rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(analyse) : 0
})

onBeforeUnmount(() => {
  disposed = true
  if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
  rafId = 0
  media.stop()
  teardownGraph()
  suggest(id, null)
})
</script>

<style scoped>
.mic {
  display: flex;
  flex-direction: column;
  gap: var(--sp-5);
  width: 100%;
  max-width: 960px;
  margin: 0 auto;
}
.mic__scope {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}
.mic__switches {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-4);
  padding: var(--sp-2) var(--sp-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-2);
}
/* M2-audio: one column at phone width; desktop keeps the toolbar row. */
.mic__controls {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  width: 100%;
}
.mic__controls--touch {
  max-width: 30rem;
}
.mic__controls--touch :deep(.kit-select),
.mic__controls--touch :deep(select) {
  width: 100%;
  min-height: 3rem;
}
.mic__controls--touch .mic__switches {
  flex-direction: column;
  align-items: stretch;
  gap: var(--sp-2);
}
.mic__controls--touch .mic__switches :deep(.kit-switch) {
  min-height: 3rem;
}

/* M5: three switches side by side wrap one-per-line at 390px, which reads as a
   mistake. Under 640px they stack deliberately. */
@media (max-width: 639px) {
  .mic__switches {
    flex-direction: column;
    align-items: stretch;
    gap: var(--sp-2);
  }
}

/* The kit switch is a 20px track; keep the whole label row a 24px+ target. */
.mic__switches :deep(.kit-switch) {
  min-height: var(--sp-6);
  align-items: center;
}
.mic__card {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  padding: var(--sp-4);
}
.mic__card-title {
  margin: 0;
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--color-text);
}
.mic__badges {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.mic__hint,
.mic__tips {
  margin: 0;
  font-size: var(--fs-xs);
  color: var(--color-text-3);
  line-height: var(--lh-normal);
}
.mic__applied-empty {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.mic__tips {
  padding-left: var(--sp-4);
}
.mic__sr {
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
</style>
