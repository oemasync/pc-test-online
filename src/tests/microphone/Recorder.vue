<template>
  <div class="recorder" :class="{ 'recorder--touch': touchFirst }">
    <p v-if="touchFirst && !recording && !audioUrl" class="recorder__touch-hint">
      {{ t('tests.microphone.recordHintPhone') }}
    </p>
    <p v-if="touchFirst && audioUrl && !recording" class="recorder__touch-hint">
      {{ t('tests.microphone.recordDonePhone') }}
    </p>
    <div class="recorder__actions">
      <KitButton
        v-if="!recording"
        variant="primary"
        :size="touchFirst ? 'lg' : 'sm'"
        data-testid="record-button"
        :disabled="!stream"
        @click="startRecording"
      >
        <template #leading>
          <Circle :size="touchFirst ? 18 : 14" />
        </template>
        {{ t('tests.microphone.recordLabel') }}
      </KitButton>
      <KitButton
        v-else
        variant="danger"
        :size="touchFirst ? 'lg' : 'sm'"
        data-testid="stop-button"
        @click="stopRecording"
      >
        <template #leading>
          <Square :size="touchFirst ? 18 : 14" />
        </template>
        {{ t('tests.microphone.stopRecordLabel') }}
      </KitButton>

      <span v-if="recording" class="recorder__timer" data-testid="record-timer">{{
        elapsedText
      }}</span>

      <KitButton
        variant="secondary"
        :size="touchFirst ? 'lg' : 'sm'"
        data-testid="play-button"
        :disabled="!audioUrl"
        @click="togglePlay"
      >
        <template #leading>
          <component :is="playing ? Pause : Play" :size="touchFirst ? 18 : 14" />
        </template>
        {{ playing ? t('tests.microphone.pauseLabel') : t('tests.microphone.playLabel') }}
      </KitButton>
    </div>

    <div v-if="recording || audioUrl" class="recorder__take">
      <canvas
        ref="waveRef"
        class="recorder__wave"
        role="img"
        :aria-label="t('tests.microphone.takeCanvas')"
      />
      <div v-if="audioUrl" class="recorder__progress">
        <span class="recorder__progress-fill" :style="{ width: progressPct + '%' }" />
      </div>
      <span class="recorder__time">{{ takeTimeText }}</span>
    </div>

    <KitCallout v-if="recorderError" tone="danger" :title="t('tests.microphone.recordFailed')">
      {{ recorderError }}
    </KitCallout>

    <audio
      v-if="audioUrl"
      ref="audioEl"
      :src="audioUrl"
      preload="auto"
      @timeupdate="onTimeUpdate"
      @ended="onEnded"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import { Circle, Pause, Play, Square } from 'lucide-vue-next'

defineOptions({ name: 'AudioRecorder' })

const MAX_SECONDS = 10

const props = defineProps<{
  stream: MediaStream | null
  /** M2-audio: phone/tablet profiles get a touch-first record→playback flow. */
  touchFirst?: boolean
}>()

const emit = defineEmits<{
  (e: 'recorded', mimeType: string): void
}>()

const { t } = useI18n()

const recording = ref(false)
const audioUrl = ref<string | null>(null)
const mimeType = ref('')
const recorderError = ref('')
const playing = ref(false)
const elapsedMs = ref(0)
const durationMs = ref(0)
const positionMs = ref(0)

const audioEl = ref<HTMLAudioElement | null>(null)
const waveRef = ref<HTMLCanvasElement | null>(null)

let recorder: MediaRecorder | null = null
let chunks: Blob[] = []
let startedAt = 0
let tickId = 0
let rafId = 0
let liveWave: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(0))
let liveAnalyser: AnalyserNode | null = null
let liveSource: MediaStreamAudioSourceNode | null = null
// One context per recording would exhaust Chromium's ~6-context page cap, so the
// context is kept for the whole take and closed on stop and on unmount.
let liveContext: AudioContext | null = null
// M2-audio: once unmounted, a late MediaRecorder onstop must not resurrect a
// take (object URL + emit) into a dead component.
let discarded = false

const elapsedText = computed(() => {
  const total = Math.max(0, Math.floor(elapsedMs.value / 1000))
  return `${total}s / ${MAX_SECONDS}s`
})

const takeTimeText = computed(() => {
  const total = Math.max(
    0,
    Math.round((recording.value ? elapsedMs.value : positionMs.value) / 1000),
  )
  return `${total}s`
})

const progressPct = computed(() => {
  const base = recording.value ? elapsedMs.value : positionMs.value
  const span = durationMs.value > 0 ? durationMs.value : MAX_SECONDS * 1000
  return Math.min(100, Math.max(0, (base / span) * 100))
})

function pickMimeType(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
  for (const candidate of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(candidate)) {
      return candidate
    }
  }
  return ''
}

function drawLiveWave(): void {
  rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(drawLiveWave) : 0
  const canvas = waveRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const width = Math.max(1, Math.round(canvas.clientWidth * dpr))
  const height = Math.max(1, Math.round(canvas.clientHeight * dpr))
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const mid = height / 2
  ctx.clearRect(0, 0, width, height)
  ctx.strokeStyle = 'var(--color-accent)'
  ctx.lineWidth = Math.max(1, dpr)
  ctx.beginPath()
  const analyser = liveAnalyser
  if (analyser) {
    if (liveWave.length !== analyser.fftSize) {
      liveWave = new Uint8Array(new ArrayBuffer(analyser.fftSize))
    }
    analyser.getByteTimeDomainData(liveWave)
  }
  for (let x = 0; x < width; x += 1) {
    const index = Math.min(liveWave.length - 1, Math.floor((x / width) * liveWave.length))
    const value = liveWave.length > 0 ? ((liveWave[index] ?? 128) - 128) / 128 : 0
    const y = mid - value * mid * 0.9
    if (x === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
}

function detachLiveAnalyser(): void {
  // M2-audio: disconnect the owned graph before closing its owned context, so
  // the stream source does not linger against a closed context.
  try {
    liveSource?.disconnect()
  } catch (err) {
    if (!(err instanceof DOMException) || err.name !== 'InvalidStateError') {
      console.debug('recorder: live source disconnect failed', err)
    }
  }
  liveSource = null
  try {
    liveAnalyser?.disconnect()
  } catch (err) {
    if (!(err instanceof DOMException) || err.name !== 'InvalidStateError') {
      console.debug('recorder: live analyser disconnect failed', err)
    }
  }
  liveAnalyser = null
  const ctx = liveContext
  liveContext = null
  if (!ctx) return
  // close() rejects when the context is already closed; nothing to do then.
  void ctx.close().catch(() => undefined)
}

function attachLiveAnalyser(stream: MediaStream): void {
  detachLiveAnalyser()
  try {
    const Ctor = window.AudioContext
    if (!Ctor) return
    const ctx = new Ctor()
    const source = ctx.createMediaStreamSource(stream)
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 1024
    source.connect(analyser)
    liveContext = ctx
    liveAnalyser = analyser
    liveSource = source
  } catch {
    detachLiveAnalyser()
  }
}

function tick(): void {
  if (!recording.value) return
  elapsedMs.value = performance.now() - startedAt
  if (elapsedMs.value >= MAX_SECONDS * 1000) {
    stopRecording()
    return
  }
  tickId = window.setTimeout(tick, 100)
}

function startRecording(): void {
  if (!props.stream || recording.value) return
  const type = pickMimeType()
  mimeType.value = type
  recorderError.value = ''
  chunks = []
  try {
    recorder = type
      ? new MediaRecorder(props.stream, { mimeType: type })
      : new MediaRecorder(props.stream)
  } catch (err) {
    recorderError.value = err instanceof Error ? err.message : t('tests.microphone.recordFailed')
    recorder = null
    return
  }
  recorder.ondataavailable = (event: BlobEvent) => {
    if (event.data && event.data.size > 0) chunks.push(event.data)
  }
  recorder.onstop = () => {
    if (discarded) {
      recorder = null
      return
    }
    recording.value = false
    if (tickId) window.clearTimeout(tickId)
    tickId = 0
    if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
    rafId = 0
    detachLiveAnalyser()
    const blob = new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' })
    if (audioUrl.value) URL.revokeObjectURL(audioUrl.value)
    audioUrl.value = URL.createObjectURL(blob)
    durationMs.value = elapsedMs.value
    positionMs.value = 0
    emit('recorded', mimeType.value)
    recorder = null
  }
  recorder.start()
  recording.value = true
  startedAt = performance.now()
  elapsedMs.value = 0
  positionMs.value = 0
  attachLiveAnalyser(props.stream)
  tick()
  drawLiveWave()
}

function stopRecording(): void {
  if (recorder && recorder.state !== 'inactive') recorder.stop()
}

function togglePlay(): void {
  const el = audioEl.value
  if (!el) return
  if (playing.value) {
    el.pause()
    playing.value = false
    return
  }
  void el.play().then(
    () => {
      playing.value = true
    },
    () => {
      playing.value = false
    },
  )
}

function onTimeUpdate(): void {
  const el = audioEl.value
  if (el) positionMs.value = el.currentTime * 1000
}

function onEnded(): void {
  playing.value = false
  positionMs.value = 0
  const el = audioEl.value
  if (el) el.currentTime = 0
}

function reset(): void {
  if (audioUrl.value) URL.revokeObjectURL(audioUrl.value)
  audioUrl.value = null
  durationMs.value = 0
  positionMs.value = 0
  elapsedMs.value = 0
}

watch(
  () => props.stream,
  () => {
    reset()
  },
)

onBeforeUnmount(() => {
  // M2-audio: stop the recorder first, then discard — stop() fires onstop
  // asynchronously, and the discard guard keeps that late callback from
  // minting an object URL into the unmounted component.
  discarded = true
  if (recorder && recorder.state !== 'inactive') recorder.stop()
  if (tickId) window.clearTimeout(tickId)
  if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
  detachLiveAnalyser()
  if (audioUrl.value) URL.revokeObjectURL(audioUrl.value)
})

defineExpose({ reset, playing, audioUrl })
</script>

<style scoped>
.recorder {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  width: 100%;
}
.recorder__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--sp-2);
}
/* M2-audio: phone/tablet record → play back is one column of big targets. */
.recorder--touch .recorder__actions {
  flex-direction: column;
  align-items: stretch;
}
.recorder--touch .recorder__actions :deep(.kit-button) {
  width: 100%;
  min-height: 3.25rem;
  justify-content: center;
}
.recorder__touch-hint {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--color-text-2);
  line-height: var(--lh-normal);
}
.recorder__timer {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-sm);
  color: var(--color-accent-text);
}
.recorder__take {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--sp-1-5);
  padding: var(--sp-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-2);
}
.recorder__wave {
  display: block;
  width: 100%;
  height: 54px;
}
.recorder__progress {
  position: relative;
  height: 4px;
  border-radius: var(--radius-pill);
  background: var(--color-surface-4);
  overflow: hidden;
}
.recorder__progress-fill {
  display: block;
  height: 100%;
  background: var(--color-accent);
}
.recorder__time {
  align-self: flex-end;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
}
</style>
