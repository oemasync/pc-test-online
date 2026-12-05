<template>
  <TestLayout
    :test-id="id"
    :title="t('tests.mouse.title')"
    :details="details"
    :can-pass="canPass"
    :metrics="metrics"
  >
    <template #instructions>
      {{ t('tests.mouse.instructions') }}
    </template>

    <template #visual>
      <div
        class="mouse-test"
        data-testid="mouse-test"
      >
        <!-- Tabs sit at the TOP of the stage; each tab's panel is the stage
             content it controls. -->
        <div class="mod-tabs">
          <KitTabs
            v-model="tab"
            :tabs="tabs"
            :label="t('tests.mouse.title')"
          />
        </div>

        <div class="mouse-test__stage">
          <MousePad
            ref="padRef"
            :pressed="pressedButtons"
            :tested="testedButtons"
            :wheel-tested="testedWheel"
            :present-buttons="presentButtons"
            :active-wheel="activeWheel"
            :hint="t('tests.mouse.buttonsHint')"
            :canvas-label="padAriaLabel"
            :diagram-label="
              t('tests.mouse.a11y.padLabel', {
                tested: requiredTested,
                total: REQUIRED_BUTTONS.length,
              })
            "
            :labels="{
              left: t('tests.mouse.buttonLeft'),
              middle: t('tests.mouse.buttonMiddle'),
              right: t('tests.mouse.buttonRight'),
              back: t('tests.mouse.buttonBack'),
              forward: t('tests.mouse.buttonForward'),
              up: t('tests.mouse.wheelUp'),
              down: t('tests.mouse.wheelDown'),
            }"
            :scroll-title="t('tests.mouse.scrollTitle')"
            :has-interacted="hasInteracted"
            @pointermove="onPointerMove"
            @pointerdown="onPointerDown"
            @pointerup="onPointerUp"
            @pointerleave="onPointerLeave"
          />
          <div
            ref="wheelSurface"
            class="mouse-test__wheel"
            data-testid="wheel-surface"
            @wheel.prevent="onWheel"
          />
        </div>

        <!-- Progress is a checklist inside the stage, never a verdict. -->
        <ol
          class="mouse-test__progress"
          data-testid="mouse-progress"
          :aria-label="t('tests.mouse.progressLabel')"
        >
          <li
            v-for="c in checks"
            :key="c.key"
            class="mouse-test__check"
            :class="{ 'is-done': c.done, 'is-optional': c.optional && !c.done }"
            :data-testid="`check-${c.key}`"
            :aria-label="`${c.label}: ${c.done ? t('tests.mouse.stateDone') : c.optional ? t('tests.mouse.stateOptional') : t('tests.mouse.statePending')}`"
          >
            <span
              class="mouse-test__tick"
              aria-hidden="true"
            >{{ c.done ? '✓' : c.optional ? '–' : '·' }}</span>
            <span>{{ c.label }}</span>
            <!-- M1: an optional row says so in words, not only in a greyed tone. -->
            <span
              v-if="c.optional && !c.done"
              class="mouse-test__check-state"
            >{{ t('tests.mouse.stateOptional') }}</span>
          </li>
        </ol>

        <div class="mouse-test__panels">
          <MouseButtonsPanel
            v-if="tab === 'buttons'"
            :tested="testedButtons"
            :pressed="pressedButtons"
            :present="presentButtons"
            :delta-mode="deltaMode"
          >
            <!-- U1: back/forward are optional, so the skip control is no longer
                 needed to pass. It stays as a way to silence the reminder. -->
            <template #skip>
              <KitButton
                v-if="presentButtons < 5 && !backForwardSkipped"
                variant="ghost"
                size="sm"
                data-testid="skip-back-forward"
                :title="t('tests.mouse.skipHint')"
                @click="skipBackForward"
              >
                {{ t('tests.mouse.skipBackForward') }}
              </KitButton>
            </template>
          </MouseButtonsPanel>
          <MousePolling
            v-else-if="tab === 'polling'"
            :median-hz="polling.medianHz"
            :nearest-rate="polling.nearestRate"
            :samples="polling.samples.length"
            :series="series"
          />
          <MouseChatter
            v-else-if="tab === 'chatter'"
            :intervals="clickTimeline.intervals"
            :chatter="clickTimeline.chatter"
            :threshold="CHATTER_THRESHOLD_MS"
            :max="DOUBLE_CLICK_MAX_MS"
            @hit="onChatterHit"
          />
          <MouseDrag
            v-else
            :dragging="drag.dragging"
            :completed="drag.completed"
            :distance="drag.distance"
            :chip-x="chipX"
            :chip-y="chipY"
            @down="onDragDown"
          />
        </div>
      </div>
    </template>

    <!-- The controls slot is only provided when there is a control to show:
         TestLayout draws a bordered toolbar for any provided controls slot, so
         an always-present wrapper renders as an empty card under the stage. -->
    <template
      v-if="showChatterAck"
      #controls
    >
      <KitButton
        variant="ghost"
        size="sm"
        data-testid="ack-chatter"
        @click="ackChatter"
      >
        {{ chatterAcked ? t('tests.mouse.chatterAcked') : t('tests.mouse.acknowledgeChatter') }}
      </KitButton>
    </template>

    <template #aside>
      <KitCallout
        tone="info"
        :title="t('tests.mouse.a11y.surfaceHint')"
      />
      <KitCallout tone="neutral">
        {{ t('tests.mouse.contextSuppressed') }}
      </KitCallout>
      <div class="mouse-test__legend">
        <h3 class="mouse-test__legend-title">
          {{ t('tests.mouse.wheel') }}
        </h3>
        <p class="mouse-test__legend-row">
          <span>{{ t('tests.mouse.deltaMode') }}:</span>
          <span
            class="mono"
            data-testid="wheel-delta-mode"
          >{{ deltaModeText }}</span>
        </p>
      </div>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Metric } from '@/core/types'
import { suggest } from '@/core/results'
import TestLayout from '@/ui/TestLayout.vue'
import KitTabs from '@/ui/kit/KitTabs.vue'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import MousePad from './MousePad.vue'
import MousePolling from './MousePolling.vue'
import MouseChatter from './MouseChatter.vue'
import MouseDrag from './MouseDrag.vue'
import MouseButtonsPanel from './MouseButtons.vue'
import {
  beginDrag,
  BUTTON_COUNT,
  CHATTER_THRESHOLD_MS,
  computeMouseMetrics,
  createClickTimeline,
  createDragState,
  DOUBLE_CLICK_MAX_MS,
  endDrag,
  pushClick,
  pushSample,
  REQUIRED_BUTTONS,
  wheelDirection,
  type ClickRecord,
  type PollingWindow,
} from './logic'

const id = 'mouse'
const { t } = useI18n()

type TabId = 'buttons' | 'polling' | 'chatter' | 'drag'
const tab = ref<TabId>('buttons')

const tabs = computed(() => [
  { value: 'buttons', label: t('tests.mouse.tabs.buttons') },
  { value: 'polling', label: t('tests.mouse.tabs.polling') },
  { value: 'chatter', label: t('tests.mouse.tabs.chatter') },
  { value: 'drag', label: t('tests.mouse.tabs.drag') },
])

// ---- state ----
const pressedButtons = ref(new Set<number>())
const testedButtons = ref(new Set<number>())
const testedWheel = ref(new Set<string>())
const activeWheel = ref<string | null>(null)
const deltaMode = ref<number | null>(null)
const hasInteracted = ref(false)
// Side buttons (back/forward) only exist on some mice: start at three and
// promote to five the moment a side button actually fires.
const presentButtons = ref(3)
const backForwardSkipped = ref(false)
const chatterAcked = ref(false)

const polling = ref<PollingWindow>({ samples: [], intervals: [], medianHz: null, nearestRate: null })
const series = ref<number[]>([])
const clickTimeline = ref(createClickTimeline())
const drag = ref(createDragState())
const chip = ref({ x: 12, y: 50 })

const padRef = ref<{
  addPoints: (points: { x: number; y: number }[], now: number) => void
} | null>(null)
const wheelSurface = ref<HTMLElement | null>(null)

// U1: how many of the two required buttons (left, right) have been pressed.
const requiredTested = computed(
  () => REQUIRED_BUTTONS.filter((b) => testedButtons.value.has(b)).length
)

// U1: the accessible label counts only the two required buttons.
const padAriaLabel = computed(() =>
  t('tests.mouse.a11y.padLabel', {
    tested: requiredTested.value,
    total: REQUIRED_BUTTONS.length,
  }),
)

const deltaModeText = computed(() => {
  // P2: no wheel event yet — a dash, not a mode that was never observed.
  if (deltaMode.value === null) return '—'
  switch (deltaMode.value) {
    case 1:
      return t('tests.mouse.deltaLines')
    case 2:
      return t('tests.mouse.deltaPages')
    default:
      return t('tests.mouse.deltaPixels')
  }
})

const chatterCount = computed(() => clickTimeline.value.chatter.length)

// The Acknowledge-chatter control only exists on the Double-click tab once
// chatter has been recorded; every other state has nothing to put in the
// TestLayout controls slot.
const showChatterAck = computed(() => tab.value === 'chatter' && chatterCount.value > 0)

interface Check {
  key: string
  label: string
  done: boolean
  /** M1: an optional check reads "optional" until it is done, never "pending". */
  optional?: boolean
}

/** In-stage progress. Five checks, ticked as the evidence arrives. */
const checks = computed<Check[]>(() => {
  const mm = computeMouseMetrics({
    testedButtons: testedButtons.value,
    presentButtons: presentButtons.value,
    testedWheel: testedWheel.value,
    polling: polling.value,
    chatterCount: chatterCount.value,
    minClickIntervalMs: clickTimeline.value.min,
    dragOk: drag.value.completed,
  })
  return [
    {
      key: 'buttons',
      // U1: "Buttons tested 2 / 2 required · 1 optional".
      label: t('tests.mouse.checkButtonsCount', {
        tested: mm.requiredTested,
        required: mm.requiredTotal,
        optional: mm.optionalTested,
      }),
      done: mm.allRequired,
    },
    {
      key: 'wheel',
      // M1: "Wheel 2 / 2 required · 2 optional".
      label: t('tests.mouse.checkWheelCount', {
        tested: mm.requiredWheelTested,
        required: mm.requiredWheelTotal,
        optional: mm.optionalWheelTested,
      }),
      done: mm.allRequiredWheel,
    },
    { key: 'polling', label: t('tests.mouse.checkPolling'), done: mm.pollingHz !== null, optional: true },
    {
      key: 'chatter',
      label: t('tests.mouse.checkChatter'),
      done: chatterCount.value === 0 && clickTimeline.value.intervals.length > 0,
    },
    { key: 'drag', label: t('tests.mouse.checkDrag'), done: mm.dragOk, optional: true },
  ]
})

const metrics = computed<Metric[]>(() => {
  const mm = computeMouseMetrics({
    testedButtons: testedButtons.value,
    presentButtons: presentButtons.value,
    testedWheel: testedWheel.value,
    polling: polling.value,
    chatterCount: chatterCount.value,
    minClickIntervalMs: clickTimeline.value.min,
    dragOk: drag.value.completed,
  })
  const buttonsTone = mm.allRequired ? 'success' : mm.requiredTested > 0 ? 'warning' : 'neutral'
  // M1: the wheel reads against the two REQUIRED directions; the tilt is a
  // separate optional row.
  const wheelTone = mm.allRequiredWheel
    ? 'success'
    : mm.requiredWheelTested > 0
      ? 'warning'
      : 'neutral'
  return [
    {
      key: 'buttonsTested',
      labelKey: 'tests.mouse.metrics.buttonsTested',
      // U1: "2 / 2 required" — the optional buttons are a separate row, shown
      // but never counted as missing.
      value: `${mm.requiredTested} / ${mm.requiredTotal}`,
      unit: t('tests.mouse.metrics.required'),
      tone: buttonsTone,
    },
    ...(mm.optionalTested > 0
      ? [
          {
            key: 'buttonsOptional',
            labelKey: 'tests.mouse.metrics.buttonsOptional',
            value: mm.optionalTested,
            tone: 'neutral' as const,
          },
        ]
      : []),
    {
      key: 'wheelDirections',
      labelKey: 'tests.mouse.metrics.wheelDirections',
      // M1: "2 / 2 required" — the tilt is counted separately below.
      value: `${mm.requiredWheelTested} / ${mm.requiredWheelTotal}`,
      unit: t('tests.mouse.metrics.required'),
      tone: wheelTone,
    },
    ...(mm.optionalWheelTested > 0
      ? [
          {
            key: 'wheelOptional',
            labelKey: 'tests.mouse.metrics.wheelOptional',
            value: mm.optionalWheelTested,
            tone: 'neutral' as const,
          },
        ]
      : []),
    {
      key: 'pollingHz',
      labelKey: 'tests.mouse.metrics.pollingHz',
      // No unit when the value is unknown: TestLayout then shows a bare "—"
      // instead of a dangling "— Hz".
      value: mm.pollingHz === null ? null : Math.round(mm.pollingHz),
      unit: mm.pollingHz === null ? undefined : 'Hz',
    },
    {
      key: 'nearestRate',
      labelKey: 'tests.mouse.metrics.nearestRate',
      value: mm.nearestRate,
      unit: mm.nearestRate === null ? undefined : 'Hz',
    },
    {
      key: 'chatterEvents',
      labelKey: 'tests.mouse.metrics.chatterEvents',
      // P2: a dash until a button has actually been pressed.
      value: mm.buttonsTested > 0 ? mm.chatterCount : null,
      tone: mm.chatterCount > 0 ? 'danger' : mm.buttonsTested > 0 ? 'success' : 'neutral',
    },
    {
      key: 'minClickIntervalMs',
      labelKey: 'tests.mouse.metrics.minClickIntervalMs',
      value: mm.minClickIntervalMs === null ? null : Math.round(mm.minClickIntervalMs),
      unit: mm.minClickIntervalMs === null ? undefined : 'ms',
    },
    {
      key: 'dragOk',
      labelKey: 'tests.mouse.metrics.dragOk',
      // P2: a dash until a drag has been attempted (completed or abandoned).
      value:
        mm.buttonsTested === 0
          ? null
          : mm.dragOk
            ? t('tests.mouse.yes')
            : t('tests.mouse.no'),
      tone: mm.dragOk ? 'success' : 'neutral',
    },
  ]
})

const details = computed(() => {
  const mm = computeMouseMetrics({
    testedButtons: testedButtons.value,
    presentButtons: presentButtons.value,
    testedWheel: testedWheel.value,
    polling: polling.value,
    chatterCount: chatterCount.value,
    minClickIntervalMs: clickTimeline.value.min,
    dragOk: drag.value.completed,
  })
  return {
    buttonsTested: mm.buttonsTested,
    buttonsTotal: mm.buttonsTotal,
    allButtonsTested: mm.allButtons,
    buttonsRequired: mm.requiredTotal,
    buttonsRequiredTested: mm.requiredTested,
    buttonsOptionalTested: mm.optionalTested,
    allRequiredTested: mm.allRequired,
    wheelDirectionsTested: mm.wheelDirections,
    wheelDeltaMode: deltaMode.value ?? 0,
    pollingRateHz: mm.pollingHz === null ? 0 : Math.round(mm.pollingHz),
    nearestPollingRateHz: mm.nearestRate ?? 0,
    pollingSamples: mm.samples,
    chatterDetected: mm.chatterCount > 0,
    chatterCount: mm.chatterCount,
    minClickIntervalMs: mm.minClickIntervalMs === null ? 0 : Math.round(mm.minClickIntervalMs),
    dragCompleted: mm.dragOk,
    dragDistancePx: Math.round(drag.value.distance),
    backForwardSkipped: backForwardSkipped.value,
  }
})

const canPass = computed(() => {
  const mm = computeMouseMetrics({
    testedButtons: testedButtons.value,
    presentButtons: presentButtons.value,
    testedWheel: testedWheel.value,
    polling: polling.value,
    chatterCount: chatterCount.value,
    minClickIntervalMs: clickTimeline.value.min,
    dragOk: drag.value.completed,
  })
  // M1: Pass is buttons + wheel, nothing else. Left and right tested, the
  // wheel scrolled up AND down, and no chatter. Middle/back/forward, the
  // horizontal tilt, the polling sample and the drag are all optional: they
  // are still shown, measured and reported, but never block Pass.
  return mm.allRequired && mm.allRequiredWheel && mm.chatterCount === 0
})

// ---- input handlers ----
const lastClicks: ClickRecord[] = []
let lastChatterClickAt: number | null = null
/** Pending wheel-flash timer, cleared on re-arm and on unmount. */
let wheelFlashTimer: number | null = null

function onPointerMove(ev: PointerEvent): void {
  hasInteracted.value = true
  const samples =
    typeof ev.getCoalescedEvents === 'function' && ev.getCoalescedEvents().length
      ? ev.getCoalescedEvents()
      : [ev]
  const pad = padRef.value
  const el = wheelSurface.value
  if (pad) {
    const rect = (el ?? document.body).getBoundingClientRect()
    pad.addPoints(
      samples.map((s) => ({ x: s.clientX - rect.left, y: s.clientY - rect.top })),
      ev.timeStamp,
    )
  }
  const win = pushSample(polling.value.samples, ev.timeStamp)
  polling.value = win
  series.value = [...series.value, win.medianHz ?? 0].slice(-120)
}

function onPointerDown(ev: PointerEvent): void {
  hasInteracted.value = true
  const b = ev.button
  if (b >= 3) presentButtons.value = BUTTON_COUNT
  pressedButtons.value = new Set(pressedButtons.value).add(b)
  testedButtons.value = new Set(testedButtons.value).add(b)
  if (b === 0 || b === 2) {
    const now = ev.timeStamp
    clickTimeline.value = pushClick(clickTimeline.value, b, now) as typeof clickTimeline.value
    if (lastChatterClickAt !== null && now - lastChatterClickAt < CHATTER_THRESHOLD_MS) {
      chatterAcked.value = false
    }
    lastChatterClickAt = now
    lastClicks.push({ button: b, timestamp: now })
  }
}

function onPointerUp(ev: PointerEvent): void {
  const next = new Set(pressedButtons.value)
  next.delete(ev.button)
  pressedButtons.value = next
}

function onPointerLeave(): void {
  pressedButtons.value = new Set()
}

function onWheel(ev: WheelEvent): void {
  hasInteracted.value = true
  deltaMode.value = ev.deltaMode
  const dir = wheelDirection(ev.deltaX, ev.deltaY)
  activeWheel.value = dir
  if (dir) testedWheel.value = new Set(testedWheel.value).add(dir)
  // One timer at a time: a second scroll must not leave the first one pending.
  if (wheelFlashTimer !== null) window.clearTimeout(wheelFlashTimer)
  wheelFlashTimer = window.setTimeout(() => {
    wheelFlashTimer = null
    if (activeWheel.value === dir) activeWheel.value = null
  }, 140)
}

function onChatterHit(): void {
  hasInteracted.value = true
  const now = performance.now()
  clickTimeline.value = pushClick(clickTimeline.value, 0, now) as typeof clickTimeline.value
}

// ---- drag ----
const DRAG_THRESHOLD = 40
let dragPointerId: number | null = null

function onDragDown(ev: PointerEvent): void {
  hasInteracted.value = true
  dragPointerId = ev.pointerId
  drag.value = beginDrag(drag.value, chip.value.x, chip.value.y)
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragUp)
}

function onDragMove(ev: PointerEvent): void {
  if (dragPointerId !== ev.pointerId) return
  const track = document.querySelector('[data-testid="drag-track"]')
  if (!(track instanceof HTMLElement)) return
  const rect = track.getBoundingClientRect()
  const x = ((ev.clientX - rect.left) / rect.width) * 100
  const y = ((ev.clientY - rect.top) / rect.height) * 100
  chip.value = { x: clamp(x, 4, 96), y: clamp(y, 8, 92) }
  const dx = ((chip.value.x - drag.value.startX) / 100) * rect.width
  const dy = ((chip.value.y - drag.value.startY) / 100) * rect.height
  drag.value = { ...drag.value, x: chip.value.x, y: chip.value.y, distance: Math.hypot(dx, dy) }
}

function onDragUp(ev: PointerEvent): void {
  if (dragPointerId !== ev.pointerId) return
  drag.value = endDrag({ ...drag.value, distance: drag.value.distance }, DRAG_THRESHOLD)
  dragPointerId = null
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragUp)
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v))
}

const chipX = computed(() => chip.value.x)
const chipY = computed(() => chip.value.y)

function skipBackForward(): void {
  backForwardSkipped.value = true
}

function ackChatter(): void {
  chatterAcked.value = true
}

function refreshSuggestion(): void {
  const mm = computeMouseMetrics({
    testedButtons: testedButtons.value,
    presentButtons: presentButtons.value,
    testedWheel: testedWheel.value,
    polling: polling.value,
    chatterCount: chatterCount.value,
    minClickIntervalMs: clickTimeline.value.min,
    dragOk: drag.value.completed,
  })
  // A real verdict only. Progress is the in-stage checklist, never a
  // suggestion: an Accept button must never be able to fail a running test.
  if (mm.chatterCount > 0) {
    suggest(id, { verdict: 'fail', reasonKey: 'tests.mouse.suggest.chatter' })
    return
  }
  // M1: the suggestion is the Pass rule itself, not the whole checklist —
  // polling and drag are optional and must not hold the suggestion back.
  if (canPass.value) {
    suggest(id, { verdict: 'pass', reasonKey: 'tests.mouse.suggest.allButtons' })
    return
  }
  suggest(id, null)
}

// The suggestion follows the evidence: any input change re-evaluates it.
watch(
  [testedButtons, testedWheel, polling, clickTimeline, drag, presentButtons, backForwardSkipped],
  refreshSuggestion,
  { deep: true },
)

onMounted(() => {
  refreshSuggestion()
})

onUnmounted(() => {
  if (wheelFlashTimer !== null) {
    window.clearTimeout(wheelFlashTimer)
    wheelFlashTimer = null
  }
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragUp)
  suggest(id, null)
})
</script>

<style scoped>
.mouse-test {
  position: relative;
  width: 100%;
  min-width: 0;
  display: grid;
  gap: var(--sp-2);
}
.mouse-test__stage {
  position: relative;
  height: 420px;
  min-width: 0;
}
.mouse-test__progress {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-1) var(--sp-3);
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.mouse-test__check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.mouse-test__check.is-optional {
  opacity: 0.55;
}

.mouse-test__check-state {
  margin-left: auto;
  font-size: 11px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.mouse-test__check.is-done {
  color: var(--color-text-1);
}
.mouse-test__tick {
  display: grid;
  place-items: center;
  flex: none;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: var(--radius-full);
  border: 1px solid var(--color-border);
  color: var(--color-text-3);
  font-size: var(--fs-xs);
  line-height: 1;
}
.mouse-test__check.is-done .mouse-test__tick {
  background: var(--color-accent-soft);
  border-color: transparent;
  color: var(--color-success);
}
.mouse-test__wheel {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 120px;
  height: 120px;
  border-radius: var(--radius-md);
}
.mod-tabs {
  /* KitTabs' list is fit-content; let it shrink and scroll instead of
     pushing the page wider than the viewport on a phone. */
  min-width: 0;
  max-width: 100%;
}
.mod-tabs > * {
  min-width: 0;
  max-width: 100%;
}
.mouse-test__panels {
  min-width: 0;
}
.mouse-test__legend {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  padding: var(--sp-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-2);
}
.mouse-test__legend-title {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
}
.mouse-test__legend-row {
  display: flex;
  justify-content: space-between;
  gap: var(--sp-3);
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.mono {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  color: var(--color-text);
}
</style>