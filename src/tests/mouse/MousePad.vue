<template>
  <div
    ref="pad"
    class="mpad"
    :class="{ 'is-reduced': reduced }"
    data-testid="mouse-surface"
    @pointermove="onPointerMove"
    @pointerdown="onPointerDown"
    @pointerup="onPointerUp"
    @pointerleave="onPointerLeave"
    @contextmenu.prevent.stop
    @auxclick.prevent.stop
    @dragstart.prevent
  >
    <canvas
      ref="canvas"
      class="mpad__canvas"
      role="img"
      :aria-label="canvasLabel"
    />

    <!-- Top view of a mouse. Body = rounded path; LEFT and RIGHT are the two
         top halves of that path split by a centre line; the wheel is a rounded
         rect in the split; side buttons are two small rounded rects on the
         left edge. -->
    <svg
      class="mpad__diagram"
      :viewBox="`0 0 ${W} ${H}`"
      role="img"
      :aria-label="diagramLabel"
    >
      <defs>
        <clipPath id="mpad-body-clip">
          <path :d="bodyPath" />
        </clipPath>
      </defs>

      <path
        class="mpad__body"
        :d="bodyPath"
      />

      <!-- left / right buttons, clipped to the body outline -->
      <g clip-path="url(#mpad-body-clip)">
        <rect
          class="mpad__btn"
          :class="buttonClass(0)"
          :x="bodyX"
          :y="bodyY"
          :width="splitX - bodyX"
          :height="splitY - bodyY"
        />
        <rect
          class="mpad__btn"
          :class="buttonClass(2)"
          :x="splitX"
          :y="bodyY"
          :width="bodyX + bodyW - splitX"
          :height="splitY - bodyY"
        />
      </g>

      <!-- tested tick: the monochrome accent-soft wash is subtle, so the
           check glyph is the unambiguous tested signal -->
      <text
        v-if="tested.has(0)"
        class="mpad__tick"
        :x="bodyX + (splitX - bodyX) / 2"
        :y="bodyY + (splitY - bodyY) / 2"
      >✓</text>
      <text
        v-if="tested.has(2)"
        class="mpad__tick"
        :x="splitX + (bodyX + bodyW - splitX) / 2"
        :y="bodyY + (splitY - bodyY) / 2"
      >✓</text>

      <!-- centre split line -->
      <line
        class="mpad__split"
        :x1="splitX"
        :y1="bodyY + 8"
        :x2="splitX"
        :y2="splitY"
      />

      <!-- wheel sits in the split -->
      <rect
        class="mpad__wheel"
        :class="wheelClass()"
        :x="wheelX"
        :y="wheelY"
        :width="wheelW"
        :height="wheelH"
        :rx="wheelW / 2"
      />

      <!-- side buttons on the left edge -->
      <rect
        class="mpad__btn mpad__btn--side"
        :class="buttonClass(3)"
        :x="bodyX - 7"
        :y="sideY"
        :width="11"
        :height="28"
        :rx="4"
      />
      <rect
        class="mpad__btn mpad__btn--side"
        :class="buttonClass(4)"
        :x="bodyX - 7"
        :y="sideY + 34"
        :width="11"
        :height="28"
        :rx="4"
      />

      <!-- wheel tick arrows -->
      <g
        v-for="a in wheelArrows"
        :key="`arrow-${a.dir}`"
        class="mpad__arrow"
        :class="{ 'is-on': activeWheel === a.dir }"
      >
        <path :d="a.d" />
      </g>
    </svg>

    <span
      v-if="testedCount === 0 && !hasInteracted"
      class="mpad__hint"
    >{{ hint }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useReducedMotion } from '@/lib/useReducedMotion'

const W = 220
const H = 340

const props = defineProps<{
  pressed: ReadonlySet<number>
  tested: ReadonlySet<number>
  /** Wheel directions exercised. The wheel's tested state keys on these, not
   *  on the middle button, so the diagram matches the Readings count. */
  wheelTested: ReadonlySet<string>
  presentButtons: number
  activeWheel: string | null
  hint: string
  canvasLabel: string
  diagramLabel: string
  hasInteracted: boolean
}>()

const emit = defineEmits<{
  (e: 'pointermove', ev: PointerEvent): void
  (e: 'pointerdown', ev: PointerEvent): void
  (e: 'pointerup', ev: PointerEvent): void
  (e: 'pointerleave'): void
}>()

const { reduced } = useReducedMotion()
const pad = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)

// ---- geometry, in SVG user units ----
const bodyX = 34
const bodyY = 16
const bodyW = 152
const bodyH = 306
const bodyR = 54
const splitX = W / 2
const splitY = 120
const wheelW = 26
const wheelH = 48
const wheelX = splitX - wheelW / 2
const wheelY = 60
const sideY = 152

/** Body outline: a slab with rounded top and bottom. */
const bodyPath = [
  `M ${bodyX} ${bodyY + bodyR}`,
  `A ${bodyR} ${bodyR} 0 0 1 ${bodyX + bodyR} ${bodyY}`,
  `H ${bodyX + bodyW - bodyR}`,
  `A ${bodyR} ${bodyR} 0 0 1 ${bodyX + bodyW} ${bodyY + bodyR}`,
  `V ${bodyY + bodyH - bodyR}`,
  `A ${bodyR} ${bodyR} 0 0 1 ${bodyX + bodyW - bodyR} ${bodyY + bodyH}`,
  `H ${bodyX + bodyR}`,
  `A ${bodyR} ${bodyR} 0 0 1 ${bodyX} ${bodyY + bodyH - bodyR}`,
  'Z',
].join(' ')

const testedCount = computed(() => props.tested.size)

const wheelArrows = computed(() => {
  const cx = splitX
  const cy = wheelY + wheelH + 30
  const s = 9
  return [
    { dir: 'up', d: `M ${cx} ${cy - 24} l ${-s} ${s} h ${s * 2} Z` },
    { dir: 'down', d: `M ${cx} ${cy + 24} l ${-s} ${-s} h ${s * 2} Z` },
    { dir: 'left', d: `M ${cx - 36} ${cy} l ${s} ${-s} v ${s * 2} Z` },
    { dir: 'right', d: `M ${cx + 36} ${cy} l ${-s} ${-s} v ${s * 2} Z` },
  ]
})

function buttonClass(id: number): string {
  const parts = ['mpad__btn']
  if (props.pressed.has(id)) parts.push('is-pressed')
  else if (props.tested.has(id)) parts.push('is-tested')
  if (id >= 3 && props.presentButtons <= 3) parts.push('is-absent')
  return parts.join(' ')
}

function wheelClass(): string {
  const parts = ['mpad__wheel']
  if (props.pressed.has(1)) parts.push('is-pressed')
  else if (props.wheelTested.size > 0) parts.push('is-tested')
  return parts.join(' ')
}

function onPointerMove(ev: PointerEvent): void {
  emit('pointermove', ev)
}
function onPointerDown(ev: PointerEvent): void {
  emit('pointerdown', ev)
}
function onPointerUp(ev: PointerEvent): void {
  emit('pointerup', ev)
}
function onPointerLeave(): void {
  emit('pointerleave')
}

// ---------- trail canvas ----------
let raf = 0
let ro: ResizeObserver | null = null
let themeObs: MutationObserver | null = null
// Fallback is a neutral grey: the palette is monochrome, so an indigo
// default would be a visible off-palette artefact if the token read fails.
let accent = '#a1a1aa'
let mounted = false
let running = true

interface TrailPoint {
  x: number
  y: number
  t: number
}
let trail: TrailPoint[] = []
const TRAIL_MS = 900
const MAX_POINTS = 400
/** True while a frame is armed; the loop clears it when it stops itself. */
let frameArmed = false

function readAccent(): void {
  const cs = getComputedStyle(document.documentElement)
  accent = cs.getPropertyValue('--color-accent').trim() || accent
}

function resize(): void {
  const c = canvas.value
  const p = pad.value
  if (!c || !p) return
  const dpr = window.devicePixelRatio || 1
  c.width = Math.max(1, Math.round(p.clientWidth * dpr))
  c.height = Math.max(1, Math.round(p.clientHeight * dpr))
  c.style.width = `${p.clientWidth}px`
  c.style.height = `${p.clientHeight}px`
}

/** Arm exactly one frame; a second call while one is armed is a no-op. */
function arm(): void {
  if (frameArmed) return
  raf = requestAnimationFrame(draw)
  frameArmed = true
}

function draw(now: number): void {
  frameArmed = false
  if (!mounted || !running) return
  const c = canvas.value
  if (!c) return
  const ctx = c.getContext('2d')
  if (!ctx) return
  const dpr = window.devicePixelRatio || 1
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, c.width / dpr, c.height / dpr)

  trail = trail.filter((p) => now - p.t <= TRAIL_MS).slice(-MAX_POINTS)

  // An empty trail has nothing left to fade: stop here instead of repainting a
  // blank canvas at display rate. addPoints() re-arms on the next sample.
  if (trail.length === 0) return

  if (reduced.value) {
    const last = trail[trail.length - 1]
    if (last) {
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(last.x, last.y, 4, 0, Math.PI * 2)
      ctx.fill()
    }
  } else {
    for (let i = 1; i < trail.length; i += 1) {
      const a = trail[i - 1]!
      const b = trail[i]!
      const alpha = Math.max(0, 1 - (now - b.t) / TRAIL_MS)
      ctx.strokeStyle = hexAlpha(accent, alpha * 0.75)
      ctx.lineWidth = 2
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }
    const head = trail[trail.length - 1]
    if (head) {
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(head.x, head.y, 3.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  arm()
}

function hexAlpha(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return `rgba(161,161,170,${alpha})`
  const n = parseInt(m[1]!, 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return `rgba(${r},${g},${b},${alpha})`
}

/** Called by the parent with coalesced samples in pad-local coordinates. */
function addPoints(points: { x: number; y: number }[], now: number): void {
  for (const p of points) trail.push({ x: p.x, y: p.y, t: now })
  if (trail.length > MAX_POINTS) trail = trail.slice(-MAX_POINTS)
  // The loop stops itself once the trail fades out; the first sample of a new
  // stroke starts it again.
  if (mounted && running) arm()
}

defineExpose({ addPoints })

function onVisibility(): void {
  running = !document.hidden
  if (!running) {
    cancelAnimationFrame(raf)
    frameArmed = false
  } else if (trail.length > 0) {
    arm()
  }
}

onMounted(() => {
  mounted = true
  readAccent()
  resize()
  arm()
  ro = new ResizeObserver(resize)
  if (pad.value) ro.observe(pad.value)
  themeObs = new MutationObserver(readAccent)
  themeObs.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  })
  document.addEventListener('visibilitychange', onVisibility)
})

onUnmounted(() => {
  mounted = false
  cancelAnimationFrame(raf)
  frameArmed = false
  ro?.disconnect()
  themeObs?.disconnect()
  document.removeEventListener('visibilitychange', onVisibility)
})
</script>

<style scoped>
.mpad {
  position: relative;
  width: 100%;
  height: 100%;
  min-width: 0;
  border-radius: var(--radius-lg);
  touch-action: none;
  cursor: crosshair;
}
.mpad__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.mpad__diagram {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  height: 94%;
  width: auto;
  max-width: 92%;
  overflow: visible;
  pointer-events: none;
}
.mpad__body {
  fill: var(--color-surface-2);
  stroke: var(--color-border-strong);
  stroke-width: 1;
}
.mpad__btn {
  fill: var(--color-surface-1);
  stroke: var(--color-border-strong);
  stroke-width: 1;
  transition:
    fill var(--dur-1) var(--ease-out),
    stroke var(--dur-1) var(--ease-out);
}
.mpad__btn.is-tested {
  fill: var(--color-accent-soft);
  stroke: var(--color-accent-line);
  stroke-width: 2;
}
.mpad__btn.is-pressed {
  fill: var(--color-accent);
  stroke: var(--color-accent);
  filter: drop-shadow(0 0 6px var(--color-accent-line));
}
.mpad__tick {
  fill: var(--color-accent-text);
  font-size: 15px;
  font-weight: 700;
  text-anchor: middle;
  dominant-baseline: central;
  pointer-events: none;
}
.mpad__btn.is-absent {
  fill: none;
  stroke: var(--color-border);
  stroke-dasharray: 3 3;
}
.mpad__split {
  stroke: var(--color-border-strong);
  stroke-width: 1;
}
.mpad__wheel {
  fill: var(--color-surface-3);
  stroke: var(--color-border-strong);
  stroke-width: 1;
  transition:
    fill var(--dur-1) var(--ease-out),
    stroke var(--dur-1) var(--ease-out);
}
.mpad__wheel.is-tested {
  fill: var(--color-accent-soft);
  stroke: var(--color-accent-line);
  stroke-width: 2;
}
.mpad__wheel.is-pressed {
  fill: var(--color-accent);
  stroke: var(--color-accent);
  filter: drop-shadow(0 0 6px var(--color-accent-line));
}
.mpad__arrow path {
  fill: var(--color-text-4);
  transition: fill var(--dur-1) var(--ease-out);
}
.mpad__arrow.is-on path {
  fill: var(--color-accent);
}
.mpad__hint {
  position: absolute;
  bottom: var(--sp-2);
  left: 50%;
  transform: translateX(-50%);
  font-size: var(--fs-xs);
  color: var(--color-text-3);
  white-space: nowrap;
}
@media (prefers-reduced-motion: reduce) {
  .mpad__btn,
  .mpad__wheel,
  .mpad__arrow path {
    transition: none;
  }
}
</style>