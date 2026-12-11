<template>
  <div
    ref="wrapEl"
    class="ts"
    :class="{
      'ts--full': isFullscreen,
      'ts--fallback': fallback,
      'ts--touch': touchMode && stageOpen,
    }"
  >
    <div class="ts__bar">
      <KitTabs
        :model-value="tab"
        :tabs="tabs"
        :label="t('tests.touch.title')"
        size="sm"
        @update:model-value="setTab"
      />
      <!-- D3: in touch mode the live chips sit in this bar, never over a cell. -->
      <div v-if="touchMode && stageOpen" class="ts__chips">
        <span class="ts__coverage" data-testid="touch-coverage">
          <span class="ts__coverage-value">{{ coverageText }}</span>
          <span class="ts__coverage-label">{{ t('tests.touch.metrics.coverage') }}</span>
        </span>
        <span class="ts__counter" data-testid="touch-counter">
          <span class="ts__counter-value">{{ activeCount }}</span>
          <span class="ts__counter-label">{{ t('tests.touch.tabMulti') }}</span>
        </span>
      </div>
      <div class="ts__actions">
        <KitButton
          v-if="tab === 'coverage' && (!touchMode || stageOpen)"
          size="sm"
          variant="secondary"
          @click="emit('done')"
        >
          {{ t('tests.touch.done') }}
        </KitButton>
        <KitButton size="sm" variant="ghost" @click="emit('reset')">
          {{ t('tests.touch.reset') }}
        </KitButton>
        <KitButton
          v-if="touchMode"
          size="sm"
          variant="ghost"
          :aria-label="t('tests.touch.exitStage')"
          data-testid="touch-stage-exit"
          @click="stageOpen = false"
        >
          <span aria-hidden="true">✕</span>
        </KitButton>
        <KitButton v-else size="sm" variant="ghost" @click="toggleFullscreen">
          {{ isFullscreen ? t('tests.touch.exitFullscreen') : t('tests.touch.fullscreen') }}
        </KitButton>
      </div>
    </div>

    <div
      ref="surfaceEl"
      class="ts__surface"
      :class="{ 'ts__surface--pen': penActive }"
      role="application"
      :aria-label="ariaLabel"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
      @pointerleave="onUp"
      @contextmenu="onContextMenu"
    >
      <canvas ref="canvasEl" class="ts__canvas" role="img" :aria-label="ariaLabel" />

      <!-- The painted state also lives in the DOM, as a class on each cell,
           so it is assertable and never only a canvas pixel. -->
      <div class="ts__cells" :style="cellGridStyle" aria-hidden="true">
        <span
          v-for="(painted, index) in covered"
          :key="index"
          class="ts__cell"
          :class="{ 'ts__cell--painted': painted, 'ts__cell--dead': finished && !painted }"
        />
      </div>

      <div v-if="tab === 'precision'" class="ts__targets" aria-hidden="true">
        <span
          v-for="(target, index) in targets"
          :key="index"
          class="ts__target"
          :class="{ 'ts__target--hit': hitTargets.has(index) }"
          :style="{ left: `${target.x * 100}%`, top: `${target.y * 100}%` }"
        />
      </div>

      <!-- Desktop keeps the chips over the surface; touch mode lifts them into
           the bar so they can never cover a cell. -->
      <template v-if="!touchMode">
        <span class="ts__coverage" data-testid="touch-coverage">
          <span class="ts__coverage-value">{{ coverageText }}</span>
          <span class="ts__coverage-label">{{ t('tests.touch.metrics.coverage') }}</span>
        </span>

        <span class="ts__counter" data-testid="touch-counter">
          <span class="ts__counter-value">{{ activeCount }}</span>
          <span class="ts__counter-label">{{ t('tests.touch.tabMulti') }}</span>
        </span>
      </template>

      <!-- D3: the browser bars cannot be removed on iPhone Safari. -->
      <p v-if="fallback" class="ts__bars" data-testid="touch-bars">
        {{ t('tests.touch.hideBars') }}
      </p>

      <div v-if="penActive" class="ts__pen" data-testid="touch-pen">
        <span class="ts__pen-row">
          <span class="ts__pen-label">{{ t('tests.touch.penPressureLabel') }}</span>
          <KitMeter
            :value="penPressure * 100"
            :min="0"
            :max="100"
            label=""
            :show-value="false"
            height="sm"
          />
        </span>
        <span class="ts__pen-row">
          <span class="ts__pen-label">{{ t('tests.touch.tiltLabel') }}</span>
          <span class="ts__pen-value">{{ tiltText }}</span>
        </span>
        <span class="ts__pen-row">
          <span class="ts__pen-label">{{ t('tests.touch.twistLabel') }}</span>
          <span class="ts__pen-value">{{ twistText }}</span>
        </span>
      </div>
    </div>

    <p class="ts__hint">
      {{ hint }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import KitTabs from '@/ui/kit/KitTabs.vue'
import KitButton from '@/ui/kit/KitButton.vue'
import KitMeter from '@/ui/kit/KitMeter.vue'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { useDeviceProfile } from '@/ui/shell/useDeviceProfile'
import type { NormalizedPoint } from './logic'
import { GRID_COLUMNS, GRID_ROWS, pointerColour } from './logic'

interface TrailPoint {
  readonly x: number
  readonly y: number
}

interface PointerState {
  x: number
  y: number
  startX: number
  startY: number
  type: string
  pressure: number
  tiltX: number
  tiltY: number
  twist: number
  colour: string
  trail: TrailPoint[]
}

const props = defineProps<{
  tab: string
  covered: readonly boolean[]
  targets: readonly NormalizedPoint[]
  hitTargets: ReadonlySet<number>
  activeCount: number
  resetToken: number
  /** D3: the tester pressed Done, so never-painted cells are now dead zones. */
  finished: boolean
}>()

const emit = defineEmits<{
  (e: 'update:tab', value: string): void
  (e: 'resize', size: { width: number; height: number }): void
  (
    e: 'point',
    payload: {
      type: 'down' | 'move' | 'up'
      x: number
      y: number
      pointerId: number
      pointerType: string
      pressure: number
      tiltX: number
      tiltY: number
      twist: number
    },
  ): void
  (e: 'done'): void
  (e: 'reset'): void
}>()

const { t } = useI18n()
const { reduced } = useReducedMotion()

// D3: the profile decides the driving mode; never UA-sniff in here.
const { profile } = useDeviceProfile()
const touchMode = computed(() => profile.value !== 'desktop')

const wrapEl = ref<HTMLElement | null>(null)
const surfaceEl = ref<HTMLElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)
const isFullscreen = ref(false)
// D3: the touch sweep is a full-viewport stage; ✕ collapses it back to the page.
const stageOpen = ref(true)
const penActive = ref(false)
const penPressure = ref(0)
const tiltX = ref(0)
const tiltY = ref(0)
const twist = ref(0)

const pointers = new Map<number, PointerState>()

// D3: the pen tab appears only once a pen has actually been seen. The other
// tabs are the same on every profile — the precision targets are how a phone
// proves its digitiser is accurate, so they stay.
const tabs = computed(() => {
  const list = [
    { value: 'coverage', label: t('tests.touch.tabCoverage') },
    { value: 'multi', label: t('tests.touch.tabMulti') },
    { value: 'precision', label: t('tests.touch.tabPrecision') },
  ]
  // D3: a tablet is offered an optional pen step whether or not a pen has been
  // seen yet — the prompt is the invitation. A desktop keeps the old rule, where
  // the tab appears only once a pen pointer actually arrives.
  if (touchMode.value || penActive.value) {
    list.push({
      value: 'pen',
      label: touchMode.value ? t('tests.touch.tabPenOptional') : t('tests.touch.tabPen'),
    })
  }
  return list
})

const hint = computed(() => {
  switch (props.tab) {
    case 'multi':
      return t('tests.touch.multiHint')
    case 'precision':
      return t('tests.touch.precisionHint')
    case 'pen':
      // The optional step has its own invitation; it never affects the verdict.
      return touchMode.value ? t('tests.touch.penOptionalHint') : t('tests.touch.penHint')
    default:
      return t('tests.touch.coverageHint')
  }
})

const coverageText = computed(() => {
  const total = props.covered.length
  if (total === 0) return '—'
  const painted = props.covered.reduce((sum, cell) => sum + (cell ? 1 : 0), 0)
  // Floor, never round: 94/96 must not read 98% while the 98% pass rule fails it.
  return `${Math.floor((painted / total) * 100)}%`
})

const tiltText = computed(() => `${format(tiltX.value, 0)}° / ${format(tiltY.value, 0)}°`)
const twistText = computed(() => `${format(twist.value, 0)}°`)

function format(value: number, digits: number): string {
  if (!Number.isFinite(value)) return '—'
  return value.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

const cellGridStyle = {
  gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
  gridTemplateRows: `repeat(${GRID_ROWS}, minmax(0, 1fr))`,
}

const ariaLabel = computed(() =>
  t('tests.touch.a11ySurface', {
    covered: props.covered.filter(Boolean).length,
    total: props.covered.length,
    touches: props.activeCount,
  }),
)

function setTab(value: string | number): void {
  emit('update:tab', String(value))
}

function onDown(event: PointerEvent): void {
  const surface = surfaceEl.value
  if (!surface) return
  event.preventDefault()
  // Synthetic and already-released pointers cannot be captured; the visual
  // state matters more than the capture, so a failure here is not fatal.
  try {
    surface.setPointerCapture?.(event.pointerId)
  } catch {
    /* pointer is gone or the event is synthetic */
  }
  const rect = surface.getBoundingClientRect()
  const x = rect.width === 0 ? 0 : (event.clientX - rect.left) / rect.width
  const y = rect.height === 0 ? 0 : (event.clientY - rect.top) / rect.height
  const colour = pointerColour(event.pointerId)
  pointers.set(event.pointerId, {
    x,
    y,
    startX: x,
    startY: y,
    type: event.pointerType,
    pressure: event.pressure,
    tiltX: event.tiltX ?? 0,
    tiltY: event.tiltY ?? 0,
    twist: event.twist ?? 0,
    colour,
    trail: [{ x, y }],
  })
  if (event.pointerType === 'pen') {
    penActive.value = true
    penPressure.value = event.pressure
    tiltX.value = event.tiltX ?? 0
    tiltY.value = event.tiltY ?? 0
    twist.value = event.twist ?? 0
  }
  emit('point', {
    type: 'down',
    x,
    y,
    pointerId: event.pointerId,
    pointerType: event.pointerType,
    pressure: event.pressure,
    tiltX: event.tiltX ?? 0,
    tiltY: event.tiltY ?? 0,
    twist: event.twist ?? 0,
  })
  dirty = true
}

function onMove(event: PointerEvent): void {
  const state = pointers.get(event.pointerId)
  const surface = surfaceEl.value
  if (!state || !surface) return
  event.preventDefault()
  const rect = surface.getBoundingClientRect()
  const x = rect.width === 0 ? 0 : (event.clientX - rect.left) / rect.width
  const y = rect.height === 0 ? 0 : (event.clientY - rect.top) / rect.height
  state.x = x
  state.y = y
  state.pressure = event.pressure
  const trail = state.trail
  trail.push({ x, y })
  if (trail.length > 48) trail.shift()
  if (event.pointerType === 'pen') {
    penPressure.value = event.pressure
    tiltX.value = event.tiltX ?? 0
    tiltY.value = event.tiltY ?? 0
    twist.value = event.twist ?? 0
  }
  emit('point', {
    type: 'move',
    x,
    y,
    pointerId: event.pointerId,
    pointerType: event.pointerType,
    pressure: event.pressure,
    tiltX: event.tiltX ?? 0,
    tiltY: event.tiltY ?? 0,
    twist: event.twist ?? 0,
  })
  dirty = true
}

function onUp(event: PointerEvent): void {
  // The up is always forwarded, even for a pointer this component never saw:
  // pointerleave/cancel can arrive for a pointer another handler already
  // released, and a swallowed up leaves the live count stuck (audit r1). The
  // reducer ignores ids it does not know, so this cannot invent a pointer.
  pointers.delete(event.pointerId)
  emit('point', {
    type: 'up',
    x: 0,
    y: 0,
    pointerId: event.pointerId,
    pointerType: event.pointerType,
    pressure: 0,
    tiltX: 0,
    tiltY: 0,
    twist: 0,
  })
  dirty = true
}

function onContextMenu(event: MouseEvent): void {
  // Round-1 item 4: a long press during a drag must not open the browser
  // context menu (Android Chrome, iOS Safari) over the surface mid-sweep.
  // The display runner already does this on its stage; the touch surface
  // paints with held fingers, so it needs the same guard on every profile.
  event.preventDefault()
}

// D3: iPhone Safari has no element fullscreen, so the surface covers the
// viewport with a fixed overlay instead and says how to hide the browser bars.
const fallback = ref(false)

async function toggleFullscreen(): Promise<void> {
  const el = wrapEl.value
  if (!el) return
  if (fallback.value) {
    fallback.value = false
    isFullscreen.value = false
    return
  }
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen()
      isFullscreen.value = false
      return
    }
    await el.requestFullscreen()
    isFullscreen.value = true
  } catch {
    fallback.value = true
    isFullscreen.value = true
  }
}

function onFullscreenChange(): void {
  if (fallback.value) return
  isFullscreen.value = document.fullscreenElement === wrapEl.value
}

interface Palette {
  line: string
  grid: string
  painted: string
  surface: string
  text: string
}

function readPalette(): Palette {
  const styles = getComputedStyle(document.documentElement)
  const get = (name: string, fallback: string): string =>
    styles.getPropertyValue(name).trim() || fallback
  return {
    line: get('--color-border', '#3f3f46'),
    grid: get('--color-border-soft', '#27272a'),
    // A painted cell must read as painted: a solid success tone, not a
    // 7%-opacity accent wash that looks exactly like an unpainted cell.
    painted: get(
      '--touch-cell-painted',
      'color-mix(in srgb, var(--color-success) 35%, transparent)',
    ),
    surface: get('--color-surface-1', '#18181b'),
    text: get('--color-text', '#fafafa'),
  }
}

let palette: Palette = readPalette()
let raf = 0
let observer: ResizeObserver | null = null
let themeObserver: MutationObserver | null = null
let dirty = true
let lastDraw = 0

function resize(): void {
  const canvas = canvasEl.value
  if (!canvas) return
  const dpr = Math.min(3, window.devicePixelRatio || 1)
  const width = canvas.clientWidth || 640
  const height = canvas.clientHeight || 400
  // The parent converts fractional touch coordinates to real pixels, so it
  // needs the surface's measured CSS size, not the backing-store size.
  emit('resize', { width, height })
  const targetW = Math.round(width * dpr)
  const targetH = Math.round(height * dpr)
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }
  dirty = true
}

function draw(): void {
  const canvas = canvasEl.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = Math.min(3, window.devicePixelRatio || 1)
  const width = canvas.width / dpr
  const height = canvas.height / dpr
  if (width <= 0 || height <= 0) return

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.scale(dpr, dpr)

  const cellW = width / GRID_COLUMNS
  const cellH = height / GRID_ROWS
  const radius = Math.min(cellW, cellH) * 0.32

  // coverage cells
  for (let i = 0; i < props.covered.length; i += 1) {
    const row = Math.floor(i / GRID_COLUMNS)
    const column = i % GRID_COLUMNS
    const x = column * cellW
    const y = row * cellH
    if (props.covered[i]) {
      // A painted cell is a solid tone block: a hairline wash of the
      // accent was indistinguishable from an unpainted cell.
      ctx.fillStyle = palette.painted
      ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2)
    } else {
      ctx.strokeStyle = palette.grid
      ctx.lineWidth = 1
      ctx.strokeRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1)
    }
  }

  // multi-touch rings with trails
  for (const [id, state] of pointers) {
    const colour = state.colour
    const trail = state.trail
    if (trail.length > 1) {
      ctx.beginPath()
      ctx.moveTo(trail[0]!.x * width, trail[0]!.y * height)
      for (let i = 1; i < trail.length; i += 1) {
        ctx.lineTo(trail[i]!.x * width, trail[i]!.y * height)
      }
      ctx.strokeStyle = colour
      ctx.globalAlpha = 0.5
      ctx.lineWidth = 2
      ctx.lineCap = 'round'
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    const cx = state.x * width
    const cy = state.y * height
    const ringRadius = state.type === 'pen' ? 6 + state.pressure * 14 : radius
    ctx.beginPath()
    ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2)
    ctx.strokeStyle = colour
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(cx, cy, 2.5, 0, Math.PI * 2)
    ctx.fillStyle = colour
    ctx.fill()
    // index label
    ctx.fillStyle = palette.text
    ctx.font = `600 11px var(--font-mono), monospace`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const labels = [...pointers.keys()]
    ctx.fillText(String(labels.indexOf(id) + 1), cx, cy - ringRadius - 8)
  }

  dirty = false
}

function frame(now: number): void {
  raf = requestAnimationFrame(frame)
  if (document.hidden) return
  const interval = reduced.value ? 400 : 32
  if (!dirty && now - lastDraw < interval) return
  if (now - lastDraw < interval) return
  lastDraw = now
  draw()
}

function onVisibility(): void {
  if (!document.hidden) dirty = true
}

watch(
  () => [props.covered.length, props.activeCount, props.tab, props.resetToken],
  () => {
    dirty = true
    pointers.clear()
  },
)

onMounted(() => {
  palette = readPalette()
  resize()
  observer = new ResizeObserver(() => resize())
  if (canvasEl.value) observer.observe(canvasEl.value)
  themeObserver = new MutationObserver(() => {
    palette = readPalette()
    dirty = true
  })
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  })
  document.addEventListener('fullscreenchange', onFullscreenChange)
  document.addEventListener('visibilitychange', onVisibility)
  raf = requestAnimationFrame(frame)
})

onUnmounted(() => {
  cancelAnimationFrame(raf)
  observer?.disconnect()
  observer = null
  themeObserver?.disconnect()
  themeObserver = null
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  document.removeEventListener('visibilitychange', onVisibility)
  pointers.clear()
})
</script>

<style scoped>
.ts {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  width: 100%;
}
/* D3: the verdict dock is fixed to the bottom of a phone viewport. Shorten the
   grid a little and pad the page so the last row can always be scrolled clear of
   it — a dead zone the tester cannot see is a dead zone they cannot report. */
/* D3: on a phone the whole viewport is the sweep. The grid fills it and the
   controls live in a slim bar above it, so no chip ever covers a cell and the
   last row can never sit under the fixed verdict dock. */
.ts--touch {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  padding: var(--sp-2);
  background: var(--color-bg);
  margin-bottom: 0;
}

.ts--touch .ts__bar {
  flex: 0 0 auto;
}

.ts__chips {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
}

/* In the bar the chips are laid out, not pinned over the grid. */
.ts--touch .ts__coverage,
.ts--touch .ts__counter {
  position: static;
  padding: var(--sp-1) var(--sp-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-2);
}

.ts--touch .ts__counter-value {
  font-size: var(--fs-lg);
}

.ts--touch .ts__surface {
  flex: 1 1 auto;
  height: auto;
  min-height: 0;
}

.ts--touch .ts__hint {
  flex: 0 0 auto;
  margin: 0;
}

.ts--full {
  background: var(--color-bg);
  padding: var(--sp-4);
  height: 100%;
  box-sizing: border-box;
}

/* D3: no element fullscreen (iPhone Safari) — cover the viewport anyway. */
.ts--fallback {
  position: fixed;
  inset: 0;
  z-index: 60;
  height: 100vh;
  height: 100dvh;
  overflow: auto;
}
.ts__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
}
.ts__actions {
  display: flex;
  gap: var(--sp-2);
  flex-wrap: wrap;
}
.ts__surface {
  position: relative;
  width: 100%;
  height: min(70vh, 640px);
  min-height: 260px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-lg);
  background:
    linear-gradient(var(--grid-line) 1px, transparent 1px) 0 0 / 100% var(--cell, 40px),
    linear-gradient(90deg, var(--grid-line) 1px, transparent 1px) 0 0 / var(--cell, 40px) 100%,
    var(--color-surface-1);
  overflow: hidden;
  /* Only this surface opts out of browser gesture handling. */
  touch-action: none;
  /* Round-1 item 4: a held finger during a drag must not start a text
     selection or the iOS long-press callout over the painted area. */
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  cursor: crosshair;
}
.ts__surface--pen {
  cursor: none;
}
.ts__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.ts__cells {
  position: absolute;
  inset: 0;
  display: grid;
  pointer-events: none;
}
.ts__cell {
  display: block;
  min-width: 0;
  min-height: 0;
  margin: 1px;
  border: 1px solid var(--color-border-soft);
  border-radius: 3px;
}
/* Painted is unmistakable: a solid success tone against the neutral cell. */
.ts__cell--painted {
  border-color: transparent;
  background: color-mix(in srgb, var(--color-success) 35%, transparent);
}

/* D3: after Done, the cells a finger never reached are the finding. */
.ts__cell--dead {
  border-color: var(--color-danger);
  background: color-mix(in srgb, var(--color-danger) 22%, transparent);
}

/* D3: the readout must sit above the canvas and the cell grid, which are both
   absolutely positioned over the whole surface — in flow it was painted under
   them and never appeared. */
.ts__coverage {
  position: absolute;
  top: var(--sp-3);
  left: var(--sp-3);
  z-index: 2;
  display: inline-flex;
  align-items: baseline;
  gap: var(--sp-1);
  padding: var(--sp-1) var(--sp-2);
  border-radius: var(--radius-pill);
  background: var(--color-surface-1);
  color: var(--color-text);
  pointer-events: none;
}

.ts__coverage-value {
  font-size: var(--fs-lg);
  font-weight: var(--fw-semibold);
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

.ts__coverage-label {
  font-size: var(--fs-2xs);
  color: var(--color-text-2);
}

.ts__bars {
  margin: 0;
  padding: var(--sp-1) var(--sp-2);
  border-radius: var(--radius-pill);
  background: var(--color-surface-1);
  color: var(--color-text);
  font-size: var(--fs-2xs);
  text-align: center;
}
.ts__targets {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.ts__target {
  position: absolute;
  width: 44px;
  height: 44px;
  transform: translate(-50%, -50%);
  border-radius: var(--radius-full);
  border: 1px dashed var(--color-border-strong);
  background: color-mix(in srgb, var(--color-surface-2) 70%, transparent);
}
.ts__target--hit {
  border-style: solid;
  border-color: var(--color-success-line);
  background: var(--color-success-soft);
}
.ts__counter {
  position: absolute;
  top: var(--sp-3);
  right: var(--sp-3);
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  padding: var(--sp-2) var(--sp-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-surface-2) 82%, transparent);
  backdrop-filter: blur(6px);
  pointer-events: none;
}
.ts__counter-value {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-3xl);
  font-weight: var(--fw-semibold);
  line-height: 1;
  color: var(--color-text);
}
.ts__counter-label {
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
}
.ts__pen {
  position: absolute;
  left: var(--sp-3);
  bottom: var(--sp-3);
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  padding: var(--sp-2) var(--sp-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-surface-2) 82%, transparent);
  pointer-events: none;
  min-width: 180px;
}
.ts__pen-row {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  align-items: center;
  gap: var(--sp-2);
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.ts__pen-value {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  color: var(--color-text);
}
.ts__hint {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
  margin: 0;
  max-width: 70ch;
  line-height: var(--lh-normal);
}

@media (max-width: 640px) {
  .ts__surface {
    height: min(60vh, 520px);
  }
}
</style>
