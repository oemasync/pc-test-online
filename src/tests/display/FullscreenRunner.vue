<template>
  <div class="runner" :class="{ 'runner--touch': touchMode }">
    <!-- P1: the gate is a normal-flow sibling ABOVE the stage, so the HUD —
         which is absolutely positioned over the stage — can never clip the
         start button. It used to live inside the stage, where the HUD's
         bottom bar sat on top of it. -->
    <div v-if="!overlayVisible" class="runner__gate">
      <!-- The screen count lives once, on the HUD pill below; repeating it
           here read as a duplicate above the start button. -->
      <KitButton variant="primary" size="md" data-testid="runner-start" @click="start">
        {{ t('tests.display.runner.start') }}
      </KitButton>
    </div>

    <!-- D2: on a phone the whole viewport is the stage. iPhone Safari has no
         element fullscreen, so useFullscreen reports a fallback and this class
         pins the stage over the page instead. -->
    <div
      ref="stageRef"
      class="runner__stage"
      :class="{ 'runner__stage--full': overlayVisible && (touchMode || active) }"
      :style="{ background: screenValue }"
      data-testid="runner-stage"
      @click="onClickStage"
      @pointerdown="onPointerDown"
      @pointerup="onPointerUp"
      @pointercancel="cancelPointer"
      @pointermove="onPointerMove"
      @contextmenu="onContextMenu"
    >
      <!-- The grid is a uniformity aid. On the dead-pixel screens it must not
           draw anything: a grey line over black is exactly where a dead pixel
           hides. The panel's :grid="false" has to reach this element. -->
      <div v-if="overlayVisible && showGrid" class="runner__grid" aria-hidden="true">
        <span v-for="n in 9" :key="n" class="runner__zone" />
      </div>

      <!-- D2: the browser bars cannot be removed on iPhone Safari; say so, and
           say how to get rid of them, once, at the top. -->
      <p v-if="overlayVisible && fallback" class="runner__bars" data-testid="runner-bars">
        {{ t('tests.display.runner.hideBars') }}
      </p>

      <div
        class="runner__hud"
        :class="{
          'runner__hud--hidden': hudHidden,
          'runner__hud--preview': !active,
        }"
        data-testid="runner-hud"
      >
        <!-- D3: one clean toolbar. The progress pill carries the position and
             the colour name. Before the stage is fullscreen the fullscreen-only
             controls (mark, exit, key hints) are a dimmed, inert preview. -->
        <div class="runner__top">
          <span class="runner__pill" data-testid="runner-progress"
            >{{
              t('tests.display.runner.screenOf', { current: index + 1, total: screens.length })
            }}
            · {{ screenName }}</span
          >
          <!-- D2: the key hints are a desktop affordance; a phone has no keys. -->
          <span v-if="!touchMode" class="runner__keys">
            <KitKbd>←</KitKbd>
            <KitKbd>→</KitKbd>
            <span class="runner__keys-label">{{ t('tests.display.runner.step') }}</span>
            <KitKbd>D</KitKbd>
            <span class="runner__keys-label">{{ t('tests.display.runner.mark') }}</span>
            <KitKbd>Esc</KitKbd>
            <span class="runner__keys-label">{{ t('tests.display.runner.exit') }}</span>
          </span>
          <span v-else class="runner__touchhint">{{ t('tests.display.runner.touchHint') }}</span>
        </div>
        <div class="runner__bottom">
          <span class="runner__count">
            {{ t('tests.display.runner.defectsMarked', { count: defects.length }) }}
          </span>
          <KitButton
            variant="secondary"
            size="sm"
            data-testid="runner-mark"
            :class="{ 'runner__mark--big': touchMode }"
            @click="mark"
          >
            {{ t('tests.display.runner.markAction') }}
            <span v-if="!touchMode" class="runner__count">{{
              t('tests.display.runner.markKey')
            }}</span>
          </KitButton>
          <KitButton
            variant="ghost"
            size="sm"
            data-testid="runner-exit"
            :aria-label="t('tests.display.runner.exitAction')"
            @click="exit"
          >
            <span v-if="touchMode" class="runner__exit-glyph" aria-hidden="true">✕</span>
            <template v-else>{{ t('tests.display.runner.exitAction') }}</template>
            <span v-if="!touchMode" class="runner__count">{{
              t('tests.display.runner.exitKey')
            }}</span>
          </KitButton>
        </div>
      </div>

      <div
        v-if="showGrid && !overlayVisible"
        class="runner__grid runner__grid--static"
        aria-hidden="true"
      >
        <span v-for="n in 9" :key="n" class="runner__zone" />
      </div>
    </div>

    <!-- Desktop: a refused fullscreen is reported, and the preview below still
         works. Only touch mode falls back to the fixed overlay. -->
    <p v-if="unavailable && !touchMode" class="runner__note" data-testid="runner-unavailable">
      {{ t('tests.display.runner.unavailable') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { KitButton, KitKbd } from '@/ui/kit'
import { useDeviceProfile } from '@/ui/shell/useDeviceProfile'
import { useFullscreen } from './useFullscreen'
import type { DisplayColor } from './logic'

interface RunnerScreen {
  name: string
  value: string
}

const props = withDefaults(
  defineProps<{
    screens: readonly RunnerScreen[] | readonly DisplayColor[]
    startIndex?: number
    grid?: boolean
  }>(),
  { startIndex: 0, grid: false },
)

const emit = defineEmits<{
  (e: 'start'): void
  (e: 'defect', screen: string): void
  (e: 'exit'): void
  (e: 'index', index: number): void
}>()

const { t } = useI18n()
const stageRef = ref<HTMLElement | null>(null)
const { unavailable, active, request, exit: exitFullscreen } = useFullscreen(stageRef)
const index = ref(props.startIndex)
const defects = ref<string[]>([])
// The grid follows the panel: Uniformity toggles it, DeadPixels turns it off.
const showGrid = ref(props.grid)
watch(
  () => props.grid,
  (grid) => {
    showGrid.value = grid
  },
)
const hudVisible = ref(true)
const overlayVisible = ref(false)

// D2: a phone or tablet drives the runner by touch. The profile is the app's
// one source of truth — never UA-sniff in here.
const { profile } = useDeviceProfile()
const touchMode = computed(() => profile.value !== 'desktop')
// D2: only a touch profile falls back to the fixed overlay. A desktop that is
// refused fullscreen (an iframe without allowfullscreen, a denied request) keeps
// the old behaviour: the note, and the inline preview still working.
const fallback = computed(() => touchMode.value && unavailable.value)

const screens = computed(() => props.screens)
const current = computed(() => screens.value[index.value])
const screenName = computed(() => current.value?.name ?? '')
const screenValue = computed(() => {
  const s = current.value
  if (!s) return 'var(--color-surface-1)'
  if (s.value.startsWith('linear-gradient') || s.value.startsWith('radial-gradient')) return s.value
  return s.value
})

const hudHidden = computed(() => !hudVisible.value)

// The runner owns window keydown only while its overlay is up. Binding it for
// the whole lifetime made 'd' on the dead-pixel tab mark a defect in whatever
// control the user was typing in, and the arrows stole focus navigation.
// D2: a phone has no keyboard, so the shortcuts are desktop-only.
watch(
  [overlayVisible, touchMode],
  ([overlay, touch]) => {
    const on = overlay && !touch
    if (on) window.addEventListener('keydown', onKeydown)
    else window.removeEventListener('keydown', onKeydown)
  },
  { immediate: true },
)

let hideTimer: ReturnType<typeof setTimeout> | null = null

function scheduleHide(): void {
  // D2: there is no hover on a phone, so an auto-hiding HUD would strand the
  // exit button. The HUD stays put while the runner is up in touch mode.
  hudVisible.value = true
  if (touchMode.value) return
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    hudVisible.value = false
  }, 2000)
}

function onPointerMove(event: PointerEvent): void {
  // D2: a moving finger is not a long press. Without this a slow swipe or a
  // drag marked a defect on the way past.
  if (longPressTimer && !longPressFired) {
    const dx = event.clientX - downX
    const dy = event.clientY - downY
    if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) cancelPointer()
  }
  scheduleHide()
}

function step(delta: number): void {
  const n = screens.value.length
  if (n === 0) return
  index.value = (index.value + delta + n) % n
  emit('index', index.value)
  scheduleHide()
}

function mark(): void {
  const name = screenName.value
  if (name && !defects.value.includes(name)) {
    defects.value = [...defects.value, name]
  }
  emit('defect', name)
  scheduleHide()
}

function exit(): void {
  exitFullscreen().catch(() => undefined)
  // D2: the runner owns the overlay, so it must drop it too — the stage class
  // depends on this, and a parent that keeps the runner mounted would otherwise
  // leave the stage covering the viewport after ✕.
  overlayVisible.value = false
  emit('exit')
}

function isFormField(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return true
  return el.isContentEditable === true
}

function onKeydown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  // Typing in a control (or a rich-text editor) is never a defect mark or a
  // step, even while the runner is up.
  if (isFormField(target)) return
  if (event.key === 'ArrowRight') {
    event.preventDefault()
    step(1)
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    step(-1)
  } else if (event.key === ' ' && target?.tagName !== 'BUTTON') {
    event.preventDefault()
    step(1)
  } else if (event.key === 'd' || event.key === 'D') {
    event.preventDefault()
    mark()
  }
}

/* ---------------- D2: touch driving ---------------- */

// A swipe is a horizontal travel past this many CSS px; anything shorter is a
// tap. A long press past LONG_PRESS_MS marks a defect instead of stepping.
const SWIPE_THRESHOLD = 40
const LONG_PRESS_MS = 500
// A finger that travels further than this is scrolling or swiping, not holding.
const MOVE_CANCEL_PX = 10

let downX = 0
let downY = 0
let longPressTimer: ReturnType<typeof setTimeout> | null = null
let longPressFired = false
// A swipe already stepped on pointerup; the click that follows the same
// gesture must be swallowed or every swipe advances two screens.
let swipeStepped = false

function onContextMenu(event: MouseEvent): void {
  // A long press on a phone opens the browser's own menu; it must not.
  if (touchMode.value) event.preventDefault()
}

function cancelPointer(): void {
  if (longPressTimer) clearTimeout(longPressTimer)
  longPressTimer = null
}

function onPointerDown(event: PointerEvent): void {
  if (!touchMode.value || !overlayVisible.value) return
  const target = event.target as HTMLElement | null
  if (target && target.closest('.runner__hud')) return
  if (!event.isPrimary) return
  downX = event.clientX
  downY = event.clientY
  longPressFired = false
  swipeStepped = false
  if (longPressTimer) clearTimeout(longPressTimer)
  longPressTimer = setTimeout(() => {
    longPressFired = true
    mark()
  }, LONG_PRESS_MS)
}

function onPointerUp(event: PointerEvent): void {
  if (!touchMode.value || !overlayVisible.value) return
  const target = event.target as HTMLElement | null
  if (target && target.closest('.runner__hud')) return
  if (!event.isPrimary) return
  cancelPointer()
  if (longPressFired) return
  const dx = event.clientX - downX
  const dy = event.clientY - downY
  if (Math.abs(dx) >= SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
    step(dx < 0 ? 1 : -1)
    swipeStepped = true
  }
}

function onClickStage(event: MouseEvent): void {
  const target = event.target as HTMLElement | null
  if (target && target.closest('.runner__hud')) return
  // D2: a long press already marked; a swipe already stepped. Only a plain tap
  // advances, and only in touch mode — desktop keeps the click-to-step too.
  if (longPressFired) {
    longPressFired = false
    return
  }
  if (swipeStepped) {
    swipeStepped = false
    return
  }
  if (touchMode.value && !overlayVisible.value) return
  step(1)
}

async function start(): Promise<void> {
  emit('start')
  overlayVisible.value = true
  scheduleHide()
  await request()
}

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = null
  cancelPointer()
})

defineExpose({ start, stageRef, defects, index, mark, step })
</script>

<style scoped>
.runner {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
}

.runner__gate {
  /* P1: the gate is a normal-flow block above the stage, not an overlay, so
       the start button can never sit under the HUD's defect bar. */
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--sp-2);
  padding: var(--sp-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface-2);
}

.runner__stage {
  position: relative;
  min-height: 14rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  cursor: pointer;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  /* D4: the HUD rows are inset by --sp-3 and rounded, so in light theme the
       surface-1 rows showed as dark arc fragments against the fullscreen
       colour at the top-left and bottom-right corners. Isolating the stage
       keeps the rounded corners clean in both themes. */
  isolation: isolate;
  background: var(--color-surface-1);
  /* D2: a finger must not scroll or zoom the page while painting the screen. */
  touch-action: manipulation;
}

/* D2: the phone/tablet stage covers the viewport — element fullscreen where the
   browser has it, a fixed overlay where it does not (iPhone Safari). */
.runner__stage--full {
  position: fixed;
  inset: 0;
  z-index: 60;
  min-height: 100vh;
  min-height: 100dvh;
  border: 0;
  border-radius: 0;
  /* D2: a horizontal drag must reach the runner as a pointermove. With
     `manipulation` the browser pans and sends pointercancel instead, so the
     swipe never fired on a real phone. */
  touch-action: none;
}

.runner__bars {
  position: absolute;
  top: var(--sp-2);
  left: 50%;
  transform: translateX(-50%);
  z-index: 1;
  max-width: 22rem;
  padding: var(--sp-1) var(--sp-2);
  border-radius: var(--radius-pill);
  background: var(--color-surface-1);
  color: var(--color-text);
  font-size: var(--fs-2xs);
  text-align: center;
}

.runner__grid {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(3, 1fr);
  pointer-events: none;
}

.runner__grid--static {
  position: relative;
  inset: auto;
  width: 100%;
  height: 14rem;
}

.runner__zone {
  border-right: 1px solid var(--color-accent-line);
  border-bottom: 1px solid var(--color-accent-line);
}

.runner__hud {
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: var(--sp-3);
  color: var(--color-text);
  transition: opacity var(--dur-2) var(--ease-out);
}

.runner__hud--hidden {
  opacity: 0;
}

/* P1: before the stage is fullscreen the fullscreen-only controls are a
   disabled preview. This dims by explicit low-emphasis colour rather than
   opacity: opacity composited the label toward the fullscreen colour and the
   result failed axe's 4.5:1 text-contrast rule in both themes. */
.runner__hud--preview .runner__top,
.runner__hud--preview .runner__bottom {
  background: var(--color-surface-2);
}

.runner__hud--preview .runner__keys,
.runner__hud--preview .runner__keys-label,
.runner__hud--preview .runner__touchhint,
.runner__hud--preview .runner__count {
  color: var(--color-text-2);
}

.runner__hud button {
  pointer-events: auto;
}

.runner__hud--hidden button {
  pointer-events: none;
}

/* The HUD floats over arbitrary fullscreen colours, so each row carries its
   own surface instead of relying on the colour underneath it. */
.runner__top,
.runner__bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-2);
  flex-wrap: wrap;
  padding: var(--sp-2);
  border-radius: var(--radius-md);
  background: var(--color-surface-1);
  color: var(--color-text);
}

.runner__pill {
  padding: var(--sp-1) var(--sp-2);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
  background: var(--color-surface-2);
  color: var(--color-text);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-semibold);
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

.runner__keys {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1);
  font-size: var(--fs-2xs);
  color: var(--color-text-2);
}

.runner__keys-label {
  margin-right: var(--sp-1);
}

.runner__touchhint {
  font-size: var(--fs-2xs);
  color: var(--color-text-2);
}

.runner__count {
  font-size: var(--fs-xs);
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

/* D2: the mark target is the one control a thumb must hit reliably. */
.runner__mark--big {
  min-height: 44px;
  min-width: 44px;
  padding-inline: var(--sp-3);
}

.runner__exit-glyph {
  font-size: var(--fs-lg);
  line-height: 1;
}

.runner__note {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}

@media (prefers-reduced-motion: reduce) {
  .runner__hud {
    transition: none;
  }
}
</style>
