<template>
  <TestLayout
    test-id="speakers"
    :title="t('tests.speakers.title')"
    :details="details"
    :metrics="metrics"
    :can-pass="canPass"
    :suggestion="suggestion"
  >
    <template #instructions>
      {{ t('tests.speakers.instructions') }}
    </template>

    <template #visual>
      <div class="stage-wrap">
        <KitCallout
          v-if="!acknowledged"
          tone="warning"
          :title="t('tests.speakers.lowerVolumeTitle')"
          data-testid="lower-volume"
        >
          {{ t('tests.speakers.lowerVolume') }}
          <template #actions>
            <KitButton
              variant="secondary"
              size="sm"
              data-testid="ack-volume"
              @click="acknowledge"
            >
              {{ t('tests.speakers.ackVolume') }}
            </KitButton>
          </template>
        </KitCallout>

        <div
          class="stage"
          :class="{ 'stage--locked': !acknowledged }"
        >
          <div
            class="stage__glow"
            aria-hidden="true"
          />
          <svg
            class="stage__svg"
            viewBox="0 0 480 200"
            role="group"
            :aria-label="stageLabel"
          >
            <g
              v-for="side in sides"
              :key="side.key"
              class="speaker"
              :class="[
                `speaker--${side.key}`,
                { 'speaker--active': activeSide === side.key || activeSide === 'both' },
                { 'speaker--heard': heard[side.key] },
              ]"
              role="button"
              :tabindex="acknowledged ? 0 : -1"
              :aria-label="
                side.key === 'left' ? t('tests.speakers.playLeft') : t('tests.speakers.playRight')
              "
              :aria-disabled="!acknowledged"
              @click="onSpeaker(side.key)"
              @pointerleave="stopChannels"
              @keydown.enter.prevent="onSpeaker(side.key)"
              @keydown.space.prevent="onSpeaker(side.key)"
            >
              <rect
                class="speaker__hit"
                :x="side.cx - 60"
                y="0"
                width="120"
                height="200"
                fill="transparent"
              />
              <g
                v-for="ring in 3"
                :key="ring"
                class="speaker__wave"
                :class="`speaker__wave--${ring}`"
              >
                <circle
                  :cx="side.cx"
                  cy="100"
                  :r="48 + ring * 14"
                  fill="none"
                />
              </g>
              <circle
                class="speaker__cone"
                :cx="side.cx"
                cy="100"
                r="48"
              />
              <circle
                class="speaker__cone-inner"
                :cx="side.cx"
                cy="100"
                r="26"
              />
              <circle
                class="speaker__dust"
                :cx="side.cx"
                cy="100"
                r="9"
              />
              <!-- P2: the side speakers had no label; all three are >= 11px. -->
              <text
                :x="side.cx"
                y="166"
                class="listener__label"
                text-anchor="middle"
              >{{ side.key === 'left' ? t('tests.speakers.leftLabel') : t('tests.speakers.rightLabel') }}</text>
            </g>

            <!-- S3: a labelled centre icon, not an ambiguous face-like shape. -->
            <g
              class="listener"
              role="img"
              :aria-label="t('tests.speakers.centreLabel')"
            >
              <circle
                cx="240"
                cy="100"
                r="48"
                class="listener__head"
              />
              <Speaker
                :x="222"
                :y="82"
                :size="36"
                class="listener__icon"
                aria-hidden="true"
              />
              <text
                x="240"
                y="166"
                class="listener__label"
                text-anchor="middle"
              >{{ t('tests.speakers.centreLabel') }}</text>
            </g>
          </svg>

          <div class="stage__readout">
            <!-- T2: the stage says in words what is locked and why, instead of a
                 bare "Locked" chip. Once acknowledged it shows what is playing. -->
            <span
              v-if="!acknowledged"
              class="stage__locknote"
              data-testid="stage-locknote"
            >{{ t('tests.speakers.lockedNote') }}</span>
            <span
              v-else
              class="stage__chip"
            >
              <span
                data-testid="channel-playing"
                aria-live="polite"
              >{{ activeLabel }}</span>
            </span>
          </div>
        </div>

        <div
          v-if="acknowledged"
          class="stage__meter"
        >
          <span class="stage__meter-label">{{ t('tests.speakers.outputLevel') }}</span>
          <KitMeter
            :value="levelPercent"
            :peak="peakPercent"
            :zones="meterZones"
            :label="t('tests.speakers.outputLevel')"
            height="md"
          />
          <!-- T1: the value carries its unit only when there is a reading; while
               nothing is playing the meter is labelled but shows no orphan dash. -->
          <span
            v-if="levelDb !== null"
            class="stage__meter-value"
            data-testid="output-level"
          >{{ levelText }}</span>
        </div>
      </div>
    </template>

    <template #controls>
      <div class="tabwrap">
        <KitTabs
          v-model="tab"
          :tabs="tabs"
          :label="t('tests.speakers.subtabsLabel')"
        >
          <template #panel="{ active }">
            <div
              v-if="active === 'channels'"
              class="panel"
            >
              <p class="panel__hint">
                {{ t('tests.speakers.channelsHint') }}
              </p>
              <div class="panel__row">
                <KitButton
                  v-for="ch in channelButtons"
                  :key="ch.value"
                  :variant="channelVariant(ch.value)"
                  size="md"
                  :disabled="!acknowledged"
                  :data-testid="`play-${ch.value}`"
                  @click="playChannel(ch.value)"
                >
                  <template #leading>
                    <component
                      :is="ch.icon"
                      :size="15"
                    />
                  </template>
                  {{ ch.label }}
                </KitButton>
              </div>
              <div class="panel__row panel__row--checks">
                <button
                  v-for="ch in heardButtons"
                  :key="ch.value"
                  type="button"
                  class="check"
                  :class="{ 'check--on': heard[ch.value] }"
                  :data-testid="`heard-${ch.value}`"
                  :aria-pressed="heard[ch.value] === true"
                  @click="toggleHeard(ch.value)"
                >
                  <span
                    class="check__box"
                    aria-hidden="true"
                  >
                    <Check :size="12" />
                  </span>
                  {{ ch.label }}
                </button>
              </div>
            </div>

            <div
              v-else-if="active === 'sweep'"
              class="panel"
            >
              <p class="panel__hint">
                {{ t('tests.speakers.sweepHint') }}
              </p>
              <div class="panel__row">
                <KitButton
                  variant="primary"
                  size="md"
                  :disabled="!acknowledged || sweepRunning"
                  data-testid="play-sweep"
                  @click="playSweep"
                >
                  <template #leading>
                    <Play :size="15" />
                  </template>
                  {{ t('tests.speakers.playSweep') }}
                </KitButton>
                <KitButton
                  variant="secondary"
                  size="md"
                  :disabled="!sweepRunning"
                  data-testid="stop-sweep"
                  @click="stopSweep"
                >
                  {{ t('tests.speakers.stopSweep') }}
                </KitButton>
              </div>
              <!-- S2: the sweep track had no label, so its fill read as a stray
                   progress bar. It is named, carries its value, and stays
                   hidden until a sweep has actually run. -->
              <div
                v-if="sweepStarted"
                class="sweep-axis"
                role="progressbar"
                :aria-label="t('tests.speakers.sweepProgress')"
                :aria-valuemin="0"
                :aria-valuemax="100"
                :aria-valuenow="sweepPercent"
                :aria-valuetext="sweepProgressText"
              >
                <div
                  class="sweep-axis__band"
                  :class="{ 'sweep-axis__band--on': hasRange }"
                  :style="bandStyle"
                />
                <div
                  class="sweep-axis__fill"
                  :style="{ width: `${sweepProgress * 100}%` }"
                />
                <div class="sweep-axis__ticks">
                  <span
                    v-for="tick in sweepTicks"
                    :key="tick.hz"
                    class="sweep-axis__tick"
                    :style="{ left: `${tick.pos * 100}%` }"
                  >{{ tick.label }}</span>
                </div>
              </div>
              <p class="panel__readout">
                <span>{{ t('tests.speakers.sweepProgress') }}</span>
                <span data-testid="sweep-progress">{{ sweepProgressText }}</span>
              </p>
              <div class="panel__row">
                <KitButton
                  variant="secondary"
                  size="sm"
                  data-testid="mark-low"
                  :disabled="!sweepRunning"
                  @click="markLow"
                >
                  {{ t('tests.speakers.heardIt') }}
                </KitButton>
                <KitButton
                  variant="secondary"
                  size="sm"
                  data-testid="mark-high"
                  :disabled="!sweepRunning"
                  @click="markHigh"
                >
                  {{ t('tests.speakers.stoppedIt') }}
                </KitButton>
              </div>
              <p
                class="panel__readout"
                data-testid="audible-range"
              >
                {{ rangeText }}
              </p>
            </div>

            <div
              v-else-if="active === 'tone'"
              class="panel"
            >
              <div class="panel__row">
                <KitSegmented
                  :model-value="presetValue"
                  :options="presetOptions"
                  :label="t('tests.speakers.frequencyPreset')"
                  size="sm"
                  @update:model-value="onPreset"
                />
              </div>
              <label class="slider">
                <span class="slider__head">
                  <span>{{ t('tests.speakers.frequency') }}</span>
                  <span class="slider__value">{{ freqText }}</span>
                </span>
                <input
                  v-model.number="logSlider"
                  type="range"
                  min="0"
                  max="1"
                  step="0.001"
                  class="slider__input"
                  data-testid="tone-frequency"
                  :disabled="!acknowledged"
                >
              </label>
              <div class="panel__row">
                <KitSegmented
                  :model-value="waveform"
                  :options="waveOptions"
                  :label="t('tests.speakers.waveform')"
                  size="sm"
                  @update:model-value="onWaveform"
                />
              </div>
              <label class="slider">
                <span class="slider__head">
                  <span>{{ t('tests.speakers.volume') }}</span>
                  <span class="slider__value">{{ volumePercent }}%</span>
                </span>
                <input
                  v-model.number="volume"
                  type="range"
                  min="0"
                  :max="maxVolume"
                  step="0.01"
                  class="slider__input"
                  data-testid="tone-volume"
                  :disabled="!acknowledged"
                >
              </label>
              <div class="panel__row">
                <KitButton
                  v-if="!tonePlaying"
                  variant="primary"
                  size="md"
                  :disabled="!acknowledged"
                  data-testid="play-tone"
                  @click="startTone"
                >
                  <template #leading>
                    <Play :size="15" />
                  </template>
                  {{ t('tests.speakers.playTone') }}
                </KitButton>
                <KitButton
                  v-else
                  variant="secondary"
                  size="md"
                  data-testid="stop-tone"
                  @click="stopTone"
                >
                  {{ t('tests.speakers.stopTone') }}
                </KitButton>
              </div>
            </div>

            <div
              v-else-if="active === 'polarity'"
              class="panel"
            >
              <p class="panel__hint">
                {{ polarityHint }}
              </p>
              <div class="panel__row">
                <KitButton
                  variant="secondary"
                  size="md"
                  :disabled="!acknowledged"
                  data-testid="play-inphase"
                  @click="playPolarity('inPhase')"
                >
                  {{ t('tests.speakers.playInPhase') }}
                </KitButton>
                <KitButton
                  variant="secondary"
                  size="md"
                  :disabled="!acknowledged"
                  data-testid="play-inverted"
                  @click="playPolarity('inverted')"
                >
                  {{ t('tests.speakers.playInverted') }}
                </KitButton>
              </div>
              <p class="panel__hint">
                {{ t('tests.speakers.polarityPrompt') }}
              </p>
              <div class="panel__row">
                <KitButton
                  v-for="opt in polarityOptions"
                  :key="opt.value"
                  :variant="polarityChoice === opt.value ? 'primary' : 'secondary'"
                  size="sm"
                  :data-testid="`polarity-${opt.value}`"
                  @click="choosePolarity(opt.value)"
                >
                  {{ opt.label }}
                </KitButton>
              </div>
            </div>

            <div
              v-else
              class="panel"
            >
              <KitSelect
                v-if="sinkSupported"
                :model-value="selectedDeviceId"
                :options="deviceOptions"
                :label="t('tests.speakers.outputDevice')"
                :hint="t('tests.speakers.outputDeviceHint')"
                data-testid="output-device"
                @update:model-value="onDevice"
              />
              <KitCallout
                v-else
                tone="info"
                :title="t('tests.speakers.outputDevice')"
                data-testid="sink-unsupported"
              >
                {{ t('tests.speakers.unsupportedSink') }}
              </KitCallout>
              <KitCallout
                v-if="sinkError"
                tone="danger"
                :title="t('tests.speakers.sinkErrorTitle')"
                data-testid="sink-error"
              >
                {{ sinkError }}
              </KitCallout>
              <div class="panel__row">
                <span class="stage__chip stage__chip--muted">{{ sampleRateText }}</span>
                <KitButton
                  variant="ghost"
                  size="sm"
                  data-testid="play-chord"
                  :disabled="!acknowledged"
                  @click="playChord"
                >
                  <template #leading>
                    <Music :size="14" />
                  </template>
                  {{ t('tests.speakers.playChord') }}
                </KitButton>
              </div>
              <p
                v-if="chordPlaying"
                class="panel__readout"
                data-testid="chord-playing"
              >
                {{ t('tests.speakers.chordPlaying') }}
              </p>
            </div>
          </template>
        </KitTabs>
      </div>
    </template>

    <template #aside>
      <!-- S5: same callout the microphone and webcam modules use, so the note
           reads as guidance rather than stray floating text. -->
      <KitCallout
        tone="info"
        :title="t('tests.speakers.asideTitle')"
        data-testid="speakers-aside-note"
      >
        {{ t('tests.speakers.asideNote') }}
      </KitCallout>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, Music, Play, Speaker, Volume2 } from 'lucide-vue-next'
import TestLayout from '@/ui/TestLayout.vue'
import {
  KitButton,
  KitCallout,
  KitMeter,
  KitSegmented,
  KitSelect,
  KitTabs,
} from '@/ui/kit'
import { useDevices } from '@/lib/media'
import { getAudioContext, resumeAudioContext } from '@/lib/audio'
import { suggest } from '@/core/results'
import { useVolumeGate } from './useGate'
import {
  DEFAULT_TONE_VOLUME,
  MAX_OUTPUT_GAIN,
  SWEEP_MAX_HZ,
  SWEEP_MIN_HZ,
  TONE_PRESETS_HZ,
  amplitudeToDb,
  audibleRangeReducer,
  audibleRangeSpanOctaves,
  clampFrequency,
  createAudibleRange,
  dbToPercent,
  detectSinkIdSupport,
  formatDb,
  formatHz,
  frequencyAtLogPosition,
  logPosition,
  markedSweepFrequency,
  midiNoteToFrequency,
  noteEnvelope,
  noteStartTime,
  NOTE_DURATION_S,
  panForChannel,
  scaleForChannel,
  pleasantChordFrequencies,
  rightChannelPolarityMultiplier,
  voiceGain,
} from './logic'
import type { Metric, Suggestion } from '@/core/types'
import type { AudibleRangeState, Channel, Polarity, Waveform } from './logic'

type TabKey = 'channels' | 'sweep' | 'tone' | 'polarity' | 'device'
type Heard = boolean | null

const { t } = useI18n()
const { devices } = useDevices('audiooutput')

const tab = ref<TabKey>('channels')
const { acknowledged, acknowledge } = useVolumeGate()

const tabs = computed(() => [
    { value: 'channels', label: t('tests.speakers.tabChannels') },
    { value: 'sweep', label: t('tests.speakers.tabSweep') },
    { value: 'tone', label: t('tests.speakers.tabTone') },
    { value: 'polarity', label: t('tests.speakers.tabPolarity') },
    { value: 'device', label: t('tests.speakers.tabDevice') },
])

/* ---------------- channels ---------------- */

const activeSide = ref<Channel | ''>('')
const heard = ref<Record<'left' | 'right', Heard>>({ left: null, right: null })
const leftHeard = computed<boolean | null>(() => heard.value.left)
const rightHeard = computed<boolean | null>(() => heard.value.right)

const sides = [
    { key: 'left' as const, cx: 90 },
    { key: 'right' as const, cx: 390 },
]

const channelButtons = computed(() => [
    { value: 'left' as Channel, label: t('tests.speakers.playLeft'), icon: Volume2 },
    { value: 'right' as Channel, label: t('tests.speakers.playRight'), icon: Volume2 },
    { value: 'both' as Channel, label: t('tests.speakers.playBoth'), icon: Volume2 },
])

const heardButtons = computed(() => [
    { value: 'left' as const, label: t('tests.speakers.heardLeft') },
    { value: 'right' as const, label: t('tests.speakers.heardRight') },
])

const activeLabel = computed(() => {
    if (!acknowledged.value) return t('tests.speakers.locked')
    if (activeSide.value === 'left') return t('tests.speakers.playingLeft')
    if (activeSide.value === 'right') return t('tests.speakers.playingRight')
    if (activeSide.value === 'both') return t('tests.speakers.playingBoth')
    return t('tests.speakers.idle')
})

const stageLabel = computed(
    () => `${t('tests.speakers.stageLabel')}: ${activeLabel.value}`,
)

function channelVariant(ch: Channel): 'primary' | 'secondary' {
    return activeSide.value === ch ? 'primary' : 'secondary'
}

function toggleHeard(side: 'left' | 'right'): void {
    heard.value = { ...heard.value, [side]: heard.value[side] === true ? false : true }
}

function onSpeaker(side: 'left' | 'right'): void {
    if (!acknowledged.value) return
    void playChannel(side)
}

/** U5: leaving the speaker stops the scale, and the stage label returns to idle.
 *  Re-pressing a channel stops the previous scale first (clearVoices). */
function stopChannels(): void {
    clearVoices()
    activeSide.value = ''
}

/* ---------------- audio plumbing ---------------- */

let ctx: AudioContext | null = null
const liveNodes: AudioNode[] = []
const liveOscs: OscillatorNode[] = []
let analyser: AnalyserNode | null = null
let meterRaf: number | null = null
const meterData = new Uint8Array(512)

// null = silence (below the -60 dBFS floor): the meter must not read 0.0 dBFS
const levelDb = ref<number | null>(null)
const peakDb = ref<number | null>(null)
const levelPercent = computed(() => (levelDb.value === null ? 0 : dbToPercent(levelDb.value)))
const peakPercent = computed(() => (peakDb.value === null ? 0 : dbToPercent(peakDb.value)))
const levelText = computed(() => formatDb(levelDb.value))
const meterZones: { from: number; tone: 'success' | 'warning' | 'danger' }[] = [
    { from: 0, tone: 'success' },
    { from: 70, tone: 'warning' },
    { from: 92, tone: 'danger' },
]

function ensureContext(): AudioContext | null {
    if (ctx) return ctx
    ctx = getAudioContext()
    if (!ctx) return null
    analyser = ctx.createAnalyser()
    analyser.fftSize = 1024
    analyser.connect(ctx.destination)
    return ctx
}

function startMeter(): void {
    if (meterRaf !== null) return
    const tick = (): void => {
        meterRaf = requestAnimationFrame(tick)
        if (!analyser) return
        analyser.getByteTimeDomainData(meterData)
        let peak = 0
        for (let i = 0; i < meterData.length; i += 1) {
            const v = (meterData[i] ?? 128) / 128 - 1
            const a = Math.abs(v)
            if (a > peak) peak = a
        }
        // amplitudeToDb floors at -60, so -60 means "no signal above the floor"
        const db = amplitudeToDb(peak)
        if (db <= -60) {
            levelDb.value = null
            peakDb.value = null
            return
        }
        levelDb.value = levelDb.value === null ? db : levelDb.value * 0.7 + db * 0.3
        peakDb.value = peakDb.value === null || db > peakDb.value ? db : peakDb.value * 0.995 + db * 0.005
    }
    meterRaf = requestAnimationFrame(tick)
}

function stopMeter(): void {
    if (meterRaf !== null) cancelAnimationFrame(meterRaf)
    meterRaf = null
}

async function connectVoice(node: AudioNode): Promise<void> {
    const context = ensureContext()
    if (!context) return
    node.connect(analyser ?? context.destination)
    startMeter()
}

function clearVoices(): void {
    for (const o of liveOscs) {
        try {
            o.stop()
        } catch {
            /* already stopped */
        }
        try {
            o.disconnect()
        } catch {
            /* already disconnected */
        }
    }
    for (const n of liveNodes) {
        try {
            n.disconnect()
        } catch {
            /* already disconnected */
        }
    }
    liveOscs.length = 0
    liveNodes.length = 0
}

async function playChannel(ch: Channel): Promise<void> {
    const context = await resumeAudioContext()
    if (!context) return
    clearVoices()
    // U5: a short scale per channel — left do re mi fa, right so la si do, both
    // the full scale on both channels. Each note gets its own oscillator, gain
    // envelope and panner, all inside the existing output ceiling.
    const notes = scaleForChannel(ch)
    const peak = voiceGain(0.2, 1)
    const start = context.currentTime
    notes.forEach((midi, i) => {
        const osc = context.createOscillator()
        const gain = context.createGain()
        const panner = context.createStereoPanner()
        panner.pan.value = panForChannel(ch)
        const t0 = noteStartTime(start, i)
        const env = noteEnvelope(t0, peak)
        gain.gain.setValueAtTime(0, t0)
        for (const pt of env) {
            if (pt.ramp === 'set') gain.gain.setValueAtTime(pt.value, pt.time)
            else if (pt.ramp === 'linear') gain.gain.linearRampToValueAtTime(pt.value, pt.time)
            else gain.gain.setTargetAtTime(pt.value, pt.time, pt.timeConstant ?? 0.01)
        }
        osc.frequency.value = midiNoteToFrequency(midi)
        osc.connect(panner)
        panner.connect(gain)
        liveNodes.push(panner, gain)
        liveOscs.push(osc)
        void connectVoice(gain)
        osc.start(t0)
        const stopAt = env[env.length - 1]?.time ?? t0 + NOTE_DURATION_S
        osc.stop(stopAt)
        if (i === notes.length - 1) {
            osc.onended = () => {
                if (activeSide.value === ch) activeSide.value = ''
            }
        }
    })
    activeSide.value = ch
}

/* ---------------- sweep ---------------- */

const sweepState = ref<AudibleRangeState>(createAudibleRange())
const sweepRunning = ref(false)
const sweepProgress = ref(0)
const SWEEP_DURATION = 10
let sweepStart = 0
let sweepOsc: OscillatorNode | null = null
let sweepRaf: number | null = null

const hasRange = computed(
    () => sweepState.value.lowHz !== null && sweepState.value.highHz !== null,
)
const lowText = computed(() =>
    sweepState.value.lowHz === null ? '—' : formatHz(sweepState.value.lowHz),
)
const highText = computed(() =>
    sweepState.value.highHz === null ? '—' : formatHz(sweepState.value.highHz),
)
const rangeText = computed(() => {
    if (!hasRange.value) {
        if (sweepState.value.lowHz !== null) return `${t('tests.speakers.lowMarked')}: ${lowText.value}`
        if (sweepState.value.highHz !== null) return `${t('tests.speakers.highMarked')}: ${highText.value}`
        return t('tests.speakers.noRange')
    }
    const oct = audibleRangeSpanOctaves(sweepState.value.lowHz!, sweepState.value.highHz!)
    return `${lowText.value} – ${highText.value} · ${oct.toFixed(1)} ${t('tests.speakers.octaves')}`
})
const shortRange = computed(() =>
    hasRange.value ? `${lowText.value} – ${highText.value}` : '—',
)

const sweepTicks = computed(() => {
    const out: { hz: number; pos: number; label: string }[] = []
    for (const hz of [20, 100, 1000, 10000, 20000]) {
        out.push({
            hz,
            pos: logPosition(hz),
            label: hz >= 1000 ? `${hz / 1000}k` : `${hz}`,
        })
    }
    return out
})

const bandStyle = computed(() => {
    const low = sweepState.value.lowHz
    const high = sweepState.value.highHz
    if (low === null || high === null || high <= low) return { left: '0%', width: '0%' }
    const a = logPosition(low)
    const b = logPosition(high)
    return { left: `${a * 100}%`, width: `${(b - a) * 100}%` }
})

// S2: the sweep track needs a readable value, not just a fill.
const sweepPercent = computed(() => Math.round(sweepProgress.value * 100))
// S2: the track is only meaningful once a sweep has begun; before that it is
// an empty axis with a stray tick and an orphan dash, so it stays hidden.
const sweepStarted = computed(() => sweepRunning.value || sweepProgress.value > 0)
const sweepProgressText = computed(() =>
    sweepRunning.value ? `${sweepPercent.value}%` : t('tests.speakers.sweepIdle'),
)

async function playSweep(): Promise<void> {
    const context = await resumeAudioContext()
    if (!context) return
    stopSweep()
    clearVoices()
    sweepState.value = createAudibleRange()
    sweepOsc = context.createOscillator()
    const gain = context.createGain()
    gain.gain.value = voiceGain(0.15, 1)
    sweepOsc.frequency.setValueAtTime(SWEEP_MIN_HZ, context.currentTime)
    sweepOsc.frequency.exponentialRampToValueAtTime(SWEEP_MAX_HZ, context.currentTime + SWEEP_DURATION)
    sweepOsc.connect(gain)
    liveNodes.push(gain)
    liveOscs.push(sweepOsc)
    await connectVoice(gain)
    sweepStart = context.currentTime
    sweepOsc.start()
    sweepOsc.stop(context.currentTime + SWEEP_DURATION)
    sweepRunning.value = true
    sweepProgress.value = 0
    const tick = (): void => {
        const c = getAudioContext()
        if (!sweepRunning.value || !c) return
        const elapsed = c.currentTime - sweepStart
        sweepProgress.value = Math.min(1, elapsed / SWEEP_DURATION)
        if (sweepProgress.value >= 1) {
            stopSweep()
            return
        }
        sweepRaf = requestAnimationFrame(tick)
    }
    sweepRaf = requestAnimationFrame(tick)
}

function stopSweep(): void {
    if (sweepRaf !== null) cancelAnimationFrame(sweepRaf)
    sweepRaf = null
    sweepRunning.value = false
    try {
        sweepOsc?.stop()
    } catch {
        /* already stopped */
    }
    try {
        sweepOsc?.disconnect()
    } catch {
        /* already disconnected */
    }
    sweepOsc = null
}

function markLow(): void {
    const context = getAudioContext()
    if (!context || !sweepRunning.value) return
    const pressTime = context.currentTime - sweepStart
    const hz = markedSweepFrequency({ pressTime, duration: SWEEP_DURATION, direction: 'rising' })
    sweepState.value = audibleRangeReducer(sweepState.value, { type: 'markLow', hz })
}

function markHigh(): void {
    const context = getAudioContext()
    if (!context || !sweepRunning.value) return
    const pressTime = context.currentTime - sweepStart
    const hz = markedSweepFrequency({ pressTime, duration: SWEEP_DURATION, direction: 'falling' })
    sweepState.value = audibleRangeReducer(sweepState.value, { type: 'markHigh', hz })
    sweepState.value = audibleRangeReducer(sweepState.value, { type: 'complete' })
}

/* ---------------- tone generator ---------------- */

const frequency = ref(440)
const logSlider = ref(logPosition(440))
const volume = ref(DEFAULT_TONE_VOLUME)
const waveform = ref<Waveform>('sine')
const tonePlaying = ref(false)
let toneOsc: OscillatorNode | null = null
let toneGain: GainNode | null = null

const freqText = computed(() => formatHz(frequency.value))
const volumePercent = computed(() => Math.round((volume.value / MAX_OUTPUT_GAIN) * 100))
const maxVolume = MAX_OUTPUT_GAIN

const presetOptions = computed(() =>
    TONE_PRESETS_HZ.map((hz) => ({ value: String(hz), label: formatHz(hz) })),
)
const presetValue = computed(() => {
    const match = TONE_PRESETS_HZ.find((hz) => Math.abs(hz - frequency.value) < 1)
    return match === undefined ? '' : String(match)
})
const waveOptions = computed(() => [
    { value: 'sine', label: t('tests.speakers.waveSine') },
    { value: 'square', label: t('tests.speakers.waveSquare') },
    { value: 'triangle', label: t('tests.speakers.waveTriangle') },
    { value: 'sawtooth', label: t('tests.speakers.waveSaw') },
])

function onPreset(value: string | number): void {
    const hz = clampFrequency(Number(value))
    frequency.value = hz
    logSlider.value = logPosition(hz)
    if (tonePlaying.value && toneOsc) toneOsc.frequency.value = hz
}

function onWaveform(value: string | number): void {
    const w = String(value) as Waveform
    waveform.value = w
    if (tonePlaying.value && toneOsc) toneOsc.type = w
}

watch(logSlider, (pos) => {
    frequency.value = frequencyAtLogPosition(Number(pos))
    if (tonePlaying.value && toneOsc) toneOsc.frequency.value = frequency.value
})

watch(volume, (v) => {
    if (tonePlaying.value && toneGain) {
        toneGain.gain.value = voiceGain(Math.max(0, Math.min(MAX_OUTPUT_GAIN, Number(v))), 1)
    }
})

async function startTone(): Promise<void> {
    const context = await resumeAudioContext()
    if (!context) return
    stopTone()
    toneOsc = context.createOscillator()
    toneGain = context.createGain()
    toneGain.gain.value = voiceGain(volume.value, 1)
    toneOsc.type = waveform.value
    toneOsc.frequency.value = frequency.value
    toneOsc.connect(toneGain)
    liveNodes.push(toneGain)
    liveOscs.push(toneOsc)
    await connectVoice(toneGain)
    toneOsc.start()
    tonePlaying.value = true
}

function stopTone(): void {
    try {
        toneOsc?.stop()
    } catch {
        /* already stopped */
    }
    try {
        toneOsc?.disconnect()
    } catch {
        /* already disconnected */
    }
    try {
        toneGain?.disconnect()
    } catch {
        /* already disconnected */
    }
    toneOsc = null
    toneGain = null
    tonePlaying.value = false
}

/* ---------------- polarity ---------------- */

const polarityChoice = ref<Polarity | ''>('')
const polarityPlayed = ref<Polarity | ''>('')
let polarityTimer: ReturnType<typeof setTimeout> | null = null

const polarityHint = computed(() => {
    if (polarityPlayed.value === 'inverted') return t('tests.speakers.invertedHint')
    if (polarityPlayed.value === 'inPhase') return t('tests.speakers.inPhaseHint')
    return t('tests.speakers.polarityIntro')
})

const polarityOptions = computed(() => [
    { value: 'inPhase' as Polarity, label: t('tests.speakers.fullerInPhase') },
    { value: 'inverted' as Polarity, label: t('tests.speakers.fullerInverted') },
])

function choosePolarity(value: Polarity): void {
    polarityChoice.value = value
}

async function playPolarity(polarity: Polarity): Promise<void> {
    const context = await resumeAudioContext()
    if (!context) return
    clearVoices()
    const leftGain = context.createGain()
    const rightGain = context.createGain()
    rightGain.gain.value = rightChannelPolarityMultiplier(polarity)
    const master = context.createGain()
    master.gain.value = voiceGain(0.2, 2)
    const oL = context.createOscillator()
    oL.frequency.value = 220
    oL.connect(leftGain)
    leftGain.connect(master)
    const oR = context.createOscillator()
    oR.frequency.value = 220
    oR.connect(rightGain)
    rightGain.connect(master)
    liveNodes.push(leftGain, rightGain, master)
    liveOscs.push(oL, oR)
    await connectVoice(master)
    oL.start()
    oR.start()
    oL.stop(context.currentTime + 0.6)
    oR.stop(context.currentTime + 0.6)
    polarityPlayed.value = polarity
    if (polarityTimer) clearTimeout(polarityTimer)
    polarityTimer = setTimeout(() => {
        polarityPlayed.value = ''
    }, 700)
}

/* ---------------- chord ---------------- */

const chordPlaying = ref(false)
let chordTimer: ReturnType<typeof setTimeout> | null = null

async function playChord(): Promise<void> {
    const context = await resumeAudioContext()
    if (!context) return
    clearVoices()
    const freqs = pleasantChordFrequencies()
    const perVoice = voiceGain(0.2, freqs.length)
    const gain = context.createGain()
    gain.gain.value = perVoice
    for (const f of freqs) {
        const o = context.createOscillator()
        o.frequency.value = f
        o.connect(gain)
        liveOscs.push(o)
        o.start()
        o.stop(context.currentTime + 0.6)
    }
    liveNodes.push(gain)
    await connectVoice(gain)
    chordPlaying.value = true
    if (chordTimer) clearTimeout(chordTimer)
    chordTimer = setTimeout(() => {
        chordPlaying.value = false
    }, 700)
}

/* ---------------- output device ---------------- */

const selectedDeviceId = ref('')
const sinkError = ref('')

const sinkSupport = computed(() =>
    detectSinkIdSupport(
        typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype,
        typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype,
    ),
)
const sinkSupported = computed(() => sinkSupport.value !== 'none')

const deviceOptions = computed(() => {
    const opts = [{ value: '', label: t('tests.speakers.defaultDevice') }]
    for (const d of devices.value) {
        opts.push({ value: d.deviceId, label: d.label || d.deviceId })
    }
    return opts
})

const outputDeviceShort = computed(() => {
    if (!selectedDeviceId.value) return t('tests.speakers.defaultDeviceShort')
    const found = devices.value.find((d) => d.deviceId === selectedDeviceId.value)
    return found?.label || t('tests.speakers.defaultDeviceShort')
})

async function onDevice(value: string | number): Promise<void> {
    const id = String(value)
    selectedDeviceId.value = id
    sinkError.value = ''
    if (sinkSupport.value !== 'audioContext') return
    // Always take a fresh context: a device change must reach the graph the
    // user is about to listen on, not a context captured before the switch.
    const context = getAudioContext()
    if (!context) return
    const sinkCtx = context as AudioContext & { setSinkId?: (sink: string) => Promise<void> }
    if (typeof sinkCtx.setSinkId !== 'function') return
    try {
        await sinkCtx.setSinkId(id)
    } catch (err) {
        console.debug('audio: setSinkId failed', err)
        sinkError.value = t('tests.speakers.sinkError')
    }
}

const sampleRate = ref(0)
function readSampleRate(): void {
    const context = ensureContext()
    sampleRate.value = context?.sampleRate ?? 0
}
const sampleRateText = computed(() =>
    sampleRate.value > 0 ? `${(sampleRate.value / 1000).toFixed(1)} kHz` : '—',
)

/* ---------------- metrics / suggestion ---------------- */


const polarityResult = computed(() => {
    if (polarityChoice.value === '') return '—'
    return polarityChoice.value === 'inPhase' ? t('tests.speakers.inPhase') : t('tests.speakers.inverted')
})
const polarityTone = computed<'success' | 'warning' | 'neutral'>(() => {
    if (polarityChoice.value === '') return 'neutral'
    return 'success'
})



const metrics = computed<Metric[]>(() => [
    {
        key: 'leftHeard',
        labelKey: 'tests.speakers.metrics.leftHeard',
        value: leftHeard.value === null ? null : leftHeard.value ? t('testLayout.yes') : t('testLayout.no'),
        tone: leftHeard.value === null ? 'neutral' : leftHeard.value ? 'success' : 'danger',
    },
    {
        key: 'rightHeard',
        labelKey: 'tests.speakers.metrics.rightHeard',
        value: rightHeard.value === null ? null : rightHeard.value ? t('testLayout.yes') : t('testLayout.no'),
        tone: rightHeard.value === null ? 'neutral' : rightHeard.value ? 'success' : 'danger',
    },
    {
        key: 'audibleLowHz',
        labelKey: 'tests.speakers.metrics.audibleLowHz',
        value: sweepState.value.lowHz === null ? null : Math.round(sweepState.value.lowHz),
        unit: sweepState.value.lowHz === null ? undefined : 'Hz',
    },
    {
        key: 'audibleHighHz',
        labelKey: 'tests.speakers.metrics.audibleHighHz',
        value: sweepState.value.highHz === null ? null : Math.round(sweepState.value.highHz),
        unit: sweepState.value.highHz === null ? undefined : 'Hz',
    },
    {
        key: 'polarityCorrect',
        labelKey: 'tests.speakers.metrics.polarityCorrect',
        value: polarityChoice.value === '' ? null : polarityResult.value,
        tone: polarityTone.value,
    },
    {
        key: 'outputDevice',
        labelKey: 'tests.speakers.metrics.outputDevice',
        value: outputDeviceShort.value,
    },
    {
        key: 'sampleRate',
        labelKey: 'tests.speakers.metrics.sampleRate',
        value: sampleRate.value > 0 ? sampleRate.value : null,
        unit: sampleRate.value > 0 ? 'Hz' : undefined,
    },
])

const details = computed(() => ({
    leftChannelPlayed: activeSide.value === 'left' || heard.value.left === true,
    rightChannelPlayed: activeSide.value === 'right' || heard.value.right === true,
    bothChannelsPlayed: activeSide.value === 'both',
    leftHeard: leftHeard.value === null ? 'unknown' : leftHeard.value ? 'yes' : 'no',
    rightHeard: rightHeard.value === null ? 'unknown' : rightHeard.value ? 'yes' : 'no',
    toneFrequencyHz: frequency.value,
    toneVolume: Number(volume.value.toFixed(2)),
    toneWaveform: waveform.value,
    sweepLowHz: sweepState.value.lowHz ?? 0,
    sweepHighHz: sweepState.value.highHz ?? 0,
    audibleRangeOctaves: hasRange.value
        ? Number(audibleRangeSpanOctaves(sweepState.value.lowHz!, sweepState.value.highHz!).toFixed(2))
        : 0,
    chordPlayed: chordPlaying.value || chordTimer !== null,
    phaseCheckPlayed: polarityPlayed.value !== '' || polarityChoice.value !== '',
    polarityCorrect:
        polarityChoice.value === '' ? 'unknown' : polarityChoice.value === 'inPhase' ? 'yes' : 'no',
    sinkIdSupported: sinkSupported.value,
    outputDeviceId: selectedDeviceId.value,
    outputDeviceLabel: outputDeviceShort.value,
    sampleRate: sampleRate.value,
}))

const bothHeard = computed(() => leftHeard.value === true && rightHeard.value === true)
const anyHeard = computed(
    () => leftHeard.value !== null || rightHeard.value !== null,
)
// Aligned with the pass suggestion: both channels confirmed IS the pass
// evidence, so the dock's Pass button unlocks at the same moment.
const canPass = computed(() => bothHeard.value)



const suggestion = computed<Suggestion | null>(() => {
    if (bothHeard.value) {
        const pass: Suggestion = {
            verdict: 'pass',
            reasonKey: 'tests.speakers.suggestBoth',
            params: { range: shortRange.value },
        }
        return pass
    }
    if (leftHeard.value === false || rightHeard.value === false) {
        const side = leftHeard.value === false ? t('tests.speakers.left') : t('tests.speakers.right')
        const dead: Suggestion = {
            verdict: 'fail',
            reasonKey: 'tests.speakers.suggestDead',
            params: { side },
        }
        return dead
    }
    if (anyHeard.value && !bothHeard.value) {
        const count = leftHeard.value === true || rightHeard.value === true ? 1 : 0
        const partial: Suggestion = {
            verdict: 'fail',
            reasonKey: 'tests.speakers.suggestPartial',
            params: { count },
        }
        return partial
    }
    return null
})

watch(
    suggestion,
    (value) => {
        suggest('speakers', value)
    },
    { immediate: true },
)

/* ---------------- lifecycle ---------------- */

readSampleRate()
watch(acknowledged, (v) => {
    if (v) readSampleRate()
})

onUnmounted(() => {
    stopMeter()
    stopSweep()
    stopTone()
    clearVoices()
    if (polarityTimer) clearTimeout(polarityTimer)
    if (chordTimer) clearTimeout(chordTimer)
    try {
        analyser?.disconnect()
    } catch {
        /* already disconnected */
    }
    analyser = null
    ctx = null
})
</script>

<style scoped>
.stage-wrap {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
}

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

.stage--locked {
    opacity: 0.55;
}

/* P2: the lock note explains the disabled state, so it stays out of the dimmed
   opacity and uses text-2 (>= 4.5:1 on the light surface). */
.stage--locked .stage__locknote {
    opacity: 1;
    color: var(--color-text-2);
}

.stage__glow {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at 50% 45%, var(--color-accent-soft) 0%, transparent 62%);
    pointer-events: none;
}

.stage__svg {
    position: relative;
    width: min(100%, 30rem);
    height: auto;
}

.speaker {
    cursor: pointer;
    outline: none;
}

.speaker--left .speaker__cone,
.speaker--left .speaker__cone-inner {
    fill: var(--color-surface-3);
}

.speaker--right .speaker__cone,
.speaker--right .speaker__cone-inner {
    fill: var(--color-surface-3);
}

.speaker__cone {
    stroke: var(--color-border-strong);
    stroke-width: 1.5;
    transition: fill var(--dur-2, 200ms) var(--ease-out, ease);
}

.speaker__cone-inner {
    stroke: var(--color-border-strong);
    stroke-width: 1;
}

.speaker__dust {
    fill: var(--color-text-4);
}

.speaker__wave circle {
    stroke: var(--color-accent);
    stroke-width: 1.5;
    opacity: 0;
}

.speaker--active .speaker__wave circle {
    animation: wave 1.4s var(--ease-out, ease) infinite;
}

.speaker--active .speaker__wave--2 circle {
    animation-delay: 0.28s;
}

.speaker--active .speaker__wave--3 circle {
    animation-delay: 0.56s;
}

.speaker--active .speaker__cone {
    fill: var(--color-accent);
    stroke: var(--color-accent);
}

.speaker--active .speaker__cone-inner {
    fill: var(--color-surface-1);
    stroke: var(--color-surface-1);
}

.speaker--active .speaker__dust {
    fill: var(--color-accent);
}

.speaker--heard .speaker__cone {
    stroke: var(--color-accent-line);
}

.speaker:focus-visible .speaker__cone {
    stroke: var(--color-accent);
    stroke-width: 2.5;
}

.listener__head {
    fill: var(--color-surface-2);
    stroke: var(--color-border-strong);
    stroke-width: 1.5;
}

.listener__icon {
    color: var(--color-text-2);
}

.listener__label {
    font-family: var(--font-mono);
    font-size: var(--fs-2xs);
    fill: var(--color-text-3);
    letter-spacing: var(--ls-wide);
    text-transform: uppercase;
}

.stage__readout {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--sp-2);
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

.stage__meter {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    width: 100%;
}

.stage__meter-label {
    flex: 0 0 auto;
    font-size: var(--fs-2xs);
    color: var(--color-text-3);
    white-space: nowrap;
}

.stage__locknote {
    flex: 0 1 auto;
    max-width: 32ch;
    font-size: var(--fs-2xs);
    color: var(--color-text-3);
    text-align: center;
}

.stage__meter :deep(.kit-meter) {
    flex: 1 1 auto;
    min-width: 0;
}

.stage__meter-value {
    flex: 0 0 auto;
    min-width: 5.5rem;
    font-family: var(--font-mono);
    font-size: var(--fs-2xs);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-2);
    text-align: right;
}

/* KitTabs sizes its list to fit-content and does not shrink as a flex item, so
   the module owns the wrapper that lets the tab strip scroll inside the
   toolbar instead of pushing the page wide. */
.tabwrap {
    min-width: 0;
    max-width: 100%;
    flex: 1 1 auto;
}

.tabwrap :deep(.kit-tabs) {
    min-width: 0;
    max-width: 100%;
}

.tabwrap :deep(.kit-tabs__list) {
    max-width: 100%;
}

.panel {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
}

.panel__hint {
    color: var(--color-text-3);
    font-size: var(--fs-xs);
}

.panel__row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    align-items: center;
}

.panel__row--checks {
    padding-top: var(--sp-1);
}

.panel__readout {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--color-text-2);
    font-variant-numeric: tabular-nums;
}

.check {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    height: 28px;
    padding: 0 var(--sp-2);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: var(--color-surface-1);
    color: var(--color-text-2);
    font: inherit;
    font-size: var(--fs-xs);
    cursor: pointer;
}

.check:hover {
    background: var(--color-surface-3);
}

.check--on {
    border-color: var(--color-accent-line);
    background: var(--color-accent-soft);
    color: var(--color-accent-text);
}

.check__box {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-xs);
    color: transparent;
}

.check--on .check__box {
    border-color: var(--color-accent);
    background: var(--color-accent);
    color: var(--color-on-accent);
}

.sweep-axis {
    position: relative;
    height: 34px;
    margin-top: var(--sp-2);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface-2);
    overflow: hidden;
}

.sweep-axis__band {
    position: absolute;
    top: 0;
    bottom: 0;
    background: var(--color-accent-soft);
    border-left: 1px solid var(--color-accent-line);
    border-right: 1px solid var(--color-accent-line);
}

.sweep-axis__band--on {
    background: var(--color-accent-soft);
}

.sweep-axis__fill {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    background: var(--color-accent);
    opacity: 0.25;
}

.sweep-axis__ticks {
    position: absolute;
    inset: 0;
}

.sweep-axis__tick {
    position: absolute;
    bottom: 2px;
    transform: translateX(-50%);
    font-family: var(--font-mono);
    font-size: var(--fs-2xs);
    color: var(--color-text-3);
    font-variant-numeric: tabular-nums;
}

.slider {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1-5);
}

.slider__head {
    display: flex;
    justify-content: space-between;
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}

.slider__value {
    font-family: var(--font-mono);
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
}

.slider__input {
    width: 100%;
    /* The native range track is 16px tall, under the 24px WCAG 2.5.8 target. */
    min-block-size: 24px;
    accent-color: var(--color-accent);
}

@media (prefers-reduced-motion: reduce) {
    .speaker--active .speaker__wave circle {
        animation: none;
        opacity: 0.55;
    }
}

@keyframes wave {
    0% {
        opacity: 0.75;
        transform: scale(0.86);
        transform-origin: center;
    }
    100% {
        opacity: 0;
        transform: scale(1.12);
        transform-origin: center;
    }
}
</style>