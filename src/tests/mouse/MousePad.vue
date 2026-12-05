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

    <!-- U2: a real mouse, drawn top-down. An ergonomic outline (narrow waist,
         tapered front), two main buttons split by a centre line, a ridged wheel
         in the split, two side buttons on the left flank, and every part
         labelled in words. Tested state uses the same fill/tone system as the
         keyboard: surface -> accent-soft + accent line -> solid accent. -->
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

      <!-- left / right main buttons, clipped to the body outline -->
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

      <!-- centre split line between the two main buttons -->
      <line
        class="mpad__split"
        :x1="splitX"
        :y1="bodyY + 10"
        :x2="splitX"
        :y2="splitY"
      />

      <!-- wheel sits in the split, with grip ridges -->
      <g
        class="mpad__wheel-group"
        :class="wheelClass()"
      >
        <rect
          class="mpad__wheel"
          :x="wheelX"
          :y="wheelY"
          :width="wheelW"
          :height="wheelH"
          :rx="wheelW / 2"
        />
        <line
          v-for="r in wheelRidges"
          :key="`ridge-${r}`"
          class="mpad__ridge"
          :x1="wheelX + 4"
          :x2="wheelX + wheelW - 4"
          :y1="r"
          :y2="r"
        />
      </g>

      <!-- side buttons on the left flank -->
      <rect
        class="mpad__btn mpad__btn--side"
        :class="sideClass(3)"
        :x="bodyX - 10"
        :y="sideY"
        :width="14"
        :height="32"
        :rx="6"
      />
      <rect
        class="mpad__btn mpad__btn--side"
        :class="sideClass(4)"
        :x="bodyX - 10"
        :y="sideY + 38"
        :width="14"
        :height="32"
        :rx="6"
      />

      <!-- part labels, in words -->
      <text
        class="mpad__label"
        :class="{ 'is-tested': tested.has(0) }"
        data-testid="mouse-part-0"
        :x="bodyX + (splitX - bodyX) / 2"
        :y="bodyY + 46"
      >
        {{ label(0) }}
      </text>
      <text
        class="mpad__label"
        :class="{ 'is-tested': tested.has(2) }"
        data-testid="mouse-part-2"
        :x="splitX + (bodyX + bodyW - splitX) / 2"
        :y="bodyY + 46"
      >
        {{ label(2) }}
      </text>
      <text
        class="mpad__label mpad__label--side"
        :class="{ 'is-tested': tested.has(3) }"
        :x="bodyX - 22"
        :y="sideY + 20"
      >
        {{ label(3) }}
      </text>
      <text
        class="mpad__label mpad__label--side"
        :class="{ 'is-tested': tested.has(4) }"
        :x="bodyX - 22"
        :y="sideY + 56"
      >
        {{ label(4) }}
      </text>
      <text
        class="mpad__label mpad__label--wheel"
        :class="{ 'is-tested': wheelTested.size > 0 }"
        data-testid="mouse-part-1"
        :x="splitX"
        :y="wheelY + wheelH + 16"
      >
        {{ label(1) }}
      </text>

      <!-- tested ticks: the accent-soft wash is subtle, so the glyph is the
           unambiguous tested signal -->
      <text
        v-if="tested.has(0)"
        class="mpad__tick"
        :x="bodyX + (splitX - bodyX) / 2"
        :y="bodyY + 74"
      >
        ✓
      </text>
      <text
        v-if="tested.has(2)"
        class="mpad__tick"
        :x="splitX + (bodyX + bodyW - splitX) / 2"
        :y="bodyY + 74"
      >
        ✓
      </text>

      <!-- U2: the four scroll directions, as a labelled legend under the mouse.
           Each entry ticks when that direction has been seen. -->
      <g class="mpad__scroll">
        <text
          class="mpad__scroll-title"
          :x="splitX"
          :y="scrollY"
        >
          {{ scrollTitle }}
        </text>
        <g
          v-for="d in scrollDirs"
          :key="`scroll-${d.dir}`"
          class="mpad__scroll-item"
          :class="{ 'is-on': wheelTested.has(d.dir) }"
          :data-testid="`mouse-scroll-${d.dir}`"
        >
          <text
            v-if="wheelTested.has(d.dir)"
            class="mpad__scroll-tick"
            :x="d.x - 9"
            :y="scrollY + 22"
          >✓</text>
          <text
            class="mpad__scroll-arrow"
            :x="d.x"
            :y="scrollY + 22"
          >{{ d.arrow }}</text>
          <text
            class="mpad__scroll-name"
            :x="d.x + 13"
            :y="scrollY + 22"
          >
            {{ d.name }}
          </text>
        </g>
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
/** U2: tall enough for the mouse plus the scroll legend under it. */
const H = 400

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
  /** U2: the part names, in words, from the module's locale file. */
  labels: {
    left: string
    middle: string
    right: string
    back: string
    forward: string
    up: string
    down: string
  }
  /** U2: the scroll legend's title, from the module's locale file. */
  scrollTitle: string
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
// U2: an ergonomic outline — 152 wide at the palm, pinched to a 116 waist just
// behind the buttons, then tapering to a 96 rounded front.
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
/** U2: the scroll legend sits clear of the body's bottom edge, inside the viewBox. */
const scrollY = bodyY + bodyH + 20

/** Body outline: rounded front, pinched waist, full palm, rounded base. */
const bodyPath = [
  `M ${bodyX} ${bodyY + bodyR}`,
  `A ${bodyR} ${bodyR} 0 0 1 ${bodyX + bodyR} ${bodyY}`,
  `H ${bodyX + bodyW - bodyR}`,
  `A ${bodyR} ${bodyR} 0 0 1 ${bodyX + bodyW} ${bodyY + bodyR}`,
  // right flank down to the waist, then in to the palm
  `C ${bodyX + bodyW} ${bodyY + 150} ${bodyX + bodyW - 18} ${bodyY + 176} ${bodyX + bodyW - 18} ${bodyY + 200}`,
  `C ${bodyX + bodyW - 18} ${bodyY + 240} ${bodyX + bodyW} ${bodyY + 252} ${bodyX + bodyW} ${bodyY + bodyH - bodyR}`,
  `A ${bodyR} ${bodyR} 0 0 1 ${bodyX + bodyW - bodyR} ${bodyY + bodyH}`,
  `H ${bodyX + bodyR}`,
  `A ${bodyR} ${bodyR} 0 0 1 ${bodyX} ${bodyY + bodyH - bodyR}`,
  `C ${bodyX} ${bodyY + 252} ${bodyX + 18} ${bodyY + 240} ${bodyX + 18} ${bodyY + 200}`,
  `C ${bodyX + 18} ${bodyY + 176} ${bodyX} ${bodyY + 150} ${bodyX} ${bodyY + bodyR}`,
  'Z',
].join(' ')

const testedCount = computed(() => props.tested.size)

/** U2: grip ridges across the wheel. */
const wheelRidges = computed(() => {
  const out: number[] = []
  for (let i = 1; i <= 4; i += 1) out.push(wheelY + (wheelH / 5) * i)
  return out
})

/** U2: the part names, keyed by MouseEvent.button. */
function label(id: number): string {
  switch (id) {
    case 0:
      return props.labels.left
    case 1:
      return props.labels.middle
    case 2:
      return props.labels.right
    case 3:
      return props.labels.back
    default:
      return props.labels.forward
  }
}

/** U2: the scroll legend. Arrows are labelled and only light up once seen. */
const scrollDirs = computed(() => {
  // U2: each item is as wide as its own arrow + name, so neighbours keep a clear
  // gap instead of running together ("Down← Left").
  const gap = 14
  const items = [
    { dir: 'up', arrow: '↑', name: props.labels.up, w: 30 },
    { dir: 'down', arrow: '↓', name: props.labels.down, w: 44 },
    { dir: 'left', arrow: '←', name: props.labels.left, w: 37 },
    { dir: 'right', arrow: '→', name: props.labels.right, w: 43 },
  ]
  const total = items.reduce((sum, it) => sum + it.w, 0) + gap * (items.length - 1)
  let x = (W - total) / 2
  return items.map((it) => {
    const at = x
    x += it.w + gap
    return { dir: it.dir, arrow: it.arrow, name: it.name, x: at }
  })
})

function buttonClass(id: number): string {
  const parts = ['mpad__btn']
  if (props.pressed.has(id)) parts.push('is-pressed')
  else if (props.tested.has(id)) parts.push('is-tested')
  if (id >= 3 && props.presentButtons <= 3) parts.push('is-absent')
  return parts.join(' ')
}

/** U2: the side buttons are always drawn as visible shapes; a mouse that does
 *  not report them is still shown, just never marked tested. */
function sideClass(id: number): string {
  const parts = ['mpad__btn', 'mpad__btn--side']
  if (props.pressed.has(id)) parts.push('is-pressed')
  else if (props.tested.has(id)) parts.push('is-tested')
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
  if (raf !== 0) return
  raf = requestAnimationFrame(draw)
}

function draw(now: number): void {
  raf = 0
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
    raf = 0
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
  raf = 0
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
/* U2: the side buttons read as buttons, not as a dashed placeholder. */
.mpad__btn--side {
  fill: var(--color-surface-2);
  stroke: var(--color-border-strong);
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
.mpad__wheel-group.is-tested .mpad__wheel {
  fill: var(--color-accent-soft);
  stroke: var(--color-accent-line);
  stroke-width: 2;
}
.mpad__wheel-group.is-pressed .mpad__wheel {
  fill: var(--color-accent);
  stroke: var(--color-accent);
  filter: drop-shadow(0 0 6px var(--color-accent-line));
}
.mpad__ridge {
  stroke: var(--color-border-strong);
  stroke-width: 1;
  stroke-linecap: round;
}
.mpad__wheel-group.is-tested .mpad__ridge {
  stroke: var(--color-accent-line);
}
.mpad__wheel-group.is-pressed .mpad__ridge {
  stroke: var(--color-surface-1);
}
/* U2: the part names. Same tone ladder as the buttons: text-3 idle,
   accent-text once tested. */
.mpad__label {
  fill: var(--color-text-3);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: var(--ls-wide);
  text-anchor: middle;
  dominant-baseline: central;
  pointer-events: none;
  transition: fill var(--dur-1) var(--ease-out);
}
.mpad__label.is-tested {
  fill: var(--color-accent-text);
}
.mpad__label--side {
  text-anchor: end;
  font-size: 10px;
}
.mpad__label--wheel {
  text-anchor: middle;
  font-size: 10px;
}
/* U2: the scroll legend under the mouse. */
.mpad__scroll-title {
  fill: var(--color-text-4);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: var(--ls-wide);
  text-anchor: middle;
}
.mpad__scroll-item text {
  font-size: 11px;
  transition: fill var(--dur-1) var(--ease-out);
}
.mpad__scroll-arrow {
  fill: var(--color-text-4);
  font-size: 12px;
}
.mpad__scroll-name {
  fill: var(--color-text-3);
}
.mpad__scroll-tick {
  fill: var(--color-accent-text);
  font-size: 11px;
  font-weight: 700;
}
.mpad__scroll-item.is-on .mpad__scroll-arrow,
.mpad__scroll-item.is-on .mpad__scroll-name {
  fill: var(--color-accent-text);
  font-weight: 700;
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
  .mpad__label,
  .mpad__scroll-item text {
    transition: none;
  }
}
</style>