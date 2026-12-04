<template>
  <div class="runner">
    <!-- P1: the gate is a normal-flow sibling ABOVE the stage, so the HUD —
         which is absolutely positioned over the stage — can never clip the
         start button. It used to live inside the stage, where the HUD's
         bottom bar sat on top of it. -->
    <div
      v-if="!overlayVisible"
      class="runner__gate"
    >
      <!-- The screen count lives once, on the HUD pill below; repeating it
           here read as a duplicate above the start button. -->
      <KitButton
        variant="primary"
        size="md"
        data-testid="runner-start"
        @click="start"
      >
        {{ t('tests.display.runner.start') }}
      </KitButton>
    </div>

    <div
      ref="stageRef"
      class="runner__stage"
      :style="{ background: screenValue }"
      data-testid="runner-stage"
      @click="onClickStage"
      @pointermove="onPointerMove"
    >
      <div
        v-if="overlayVisible"
        class="runner__grid"
        :class="{ 'runner__grid--on': showGrid }"
        aria-hidden="true"
      >
        <span
          v-for="n in 9"
          :key="n"
          class="runner__zone"
        />
      </div>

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
          <span
            class="runner__pill"
            data-testid="runner-progress"
          >{{ t('tests.display.runner.screenOf', { current: index + 1, total: screens.length }) }} · {{ screenName }}</span>
          <span class="runner__keys">
            <KitKbd>←</KitKbd>
            <KitKbd>→</KitKbd>
            <span class="runner__keys-label">{{ t('tests.display.runner.step') }}</span>
            <KitKbd>D</KitKbd>
            <span class="runner__keys-label">{{ t('tests.display.runner.mark') }}</span>
            <KitKbd>Esc</KitKbd>
            <span class="runner__keys-label">{{ t('tests.display.runner.exit') }}</span>
          </span>
        </div>
        <div class="runner__bottom">
          <span class="runner__count">
            {{ t('tests.display.runner.defectsMarked', { count: defects.length }) }}
          </span>
          <KitButton
            variant="secondary"
            size="sm"
            data-testid="runner-mark"
            @click="mark"
          >
            {{ t('tests.display.runner.markAction') }}
            <span class="runner__count">{{ t('tests.display.runner.markKey') }}</span>
          </KitButton>
          <KitButton
            variant="ghost"
            size="sm"
            data-testid="runner-exit"
            @click="exit"
          >
            {{ t('tests.display.runner.exitAction') }}
            <span class="runner__count">{{ t('tests.display.runner.exitKey') }}</span>
          </KitButton>
        </div>
      </div>

      <div
        v-if="showGrid && !overlayVisible"
        class="runner__grid runner__grid--static"
        aria-hidden="true"
      >
        <span
          v-for="n in 9"
          :key="n"
          class="runner__zone"
        />
      </div>
    </div>

    <p
      v-if="unavailable"
      class="runner__note"
      data-testid="runner-unavailable"
    >
      {{ t('tests.display.runner.unavailable') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { KitButton, KitKbd } from '@/ui/kit'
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
const showGrid = ref(props.grid)
const hudVisible = ref(true)
const overlayVisible = ref(false)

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
watch(
    overlayVisible,
    (overlay) => {
        if (overlay) window.addEventListener('keydown', onKeydown)
        else window.removeEventListener('keydown', onKeydown)
    },
    { immediate: true },
)

let hideTimer: ReturnType<typeof setTimeout> | null = null

function scheduleHide(): void {
    hudVisible.value = true
    if (hideTimer) clearTimeout(hideTimer)
    hideTimer = setTimeout(() => {
        hudVisible.value = false
    }, 2000)
}

function onPointerMove(): void {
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
    void exitFullscreen()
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

function onClickStage(event: MouseEvent): void {
    const target = event.target as HTMLElement | null
    if (target && target.closest('.runner__hud')) return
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

.runner__count {
    font-size: var(--fs-xs);
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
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