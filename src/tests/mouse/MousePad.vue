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
    @mousedown.prevent.stop
  >
    <canvas
      ref="canvas"
      class="mpad__canvas"
      role="img"
      :aria-label="canvasLabel"
    />
    <svg
      class="mpad__diagram"
      :viewBox="`0 0 ${W} ${H}`"
      role="img"
      :aria-label="diagramLabel"
    >
      <!-- body -->
      <rect
        class="mpad__body"
        :x="bodyX"
        :y="bodyY"
        :width="bodyW"
        :height="bodyH"
        :rx="bodyR"
      />
      <!-- buttons -->
      <path
        v-for="b in buttonShapes"
        :key="`${b.id}-shape`"
        class="mpad__btn"
        :class="buttonClass(b.id)"
        :d="b.d"
        :data-testid="`mouse-button-${b.id}`"
      />
      <!-- wheel -->
      <rect
        class="mpad__wheel"
        :class="{ 'is-active': pressed.has(1) }"
        :x="wheelX"
        :y="wheelY"
        :width="wheelW"
        :height="wheelH"
        :rx="wheelW / 2"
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
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useReducedMotion } from '@/lib/useReducedMotion'

const W = 220
const H = 320

const props = defineProps<{
  pressed: ReadonlySet<number>
  tested: ReadonlySet<number>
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

const bodyX = 40
const bodyY = 20
const bodyW = 140
const bodyH = 270
const bodyR = 46
const wheelX = W / 2 - 11
const wheelY = 96
const wheelW = 22
const wheelH = 40

const testedCount = computed(() => props.tested.size)

interface BtnShape {
  id: number
  d: string
}

const buttonShapes = computed<BtnShape[]>(() => {
  const shapes: BtnShape[] = []
  const left = bodyX
  const top = bodyY
  const w = bodyW
  const h = bodyH
  // left / right / middle split the top block; back/forward sit on the left flank
  shapes.push({
    id: 0,
    d: `M ${left + 6} ${top + 6} H ${W / 2 - 4} V ${top + 96} H ${left + 6} Z`,
  })
  shapes.push({
    id: 2,
    d: `M ${W / 2 + 4} ${top + 6} H ${left + w - 6} V ${top + 96} H ${W / 2 + 4} Z`,
  })
  shapes.push({
    id: 1,
    d: `M ${W / 2 - 16} ${top + 100} H ${W / 2 + 16} V ${top + 140} H ${W / 2 - 16} Z`,
  })
  shapes.push({ id: 3, d: `M ${left + 4} ${top + 150} h 12 v 34 h -12 Z` })
  shapes.push({ id: 4, d: `M ${left + 4} ${top + 196} h 12 v 34 h -12 Z` })
  void h
  return shapes
})

const wheelArrows = computed(() => {
  const cx = W / 2
  const cy = wheelY + wheelH / 2
  const s = 9
  return [
    { dir: 'up', d: `M ${cx} ${cy - 26} l ${-s} ${s} h ${s * 2} Z` },
    { dir: 'down', d: `M ${cx} ${cy + 26} l ${-s} ${-s} h ${s * 2} Z` },
    { dir: 'left', d: `M ${cx - 30} ${cy} l ${s} ${-s} v ${s * 2} Z` },
    { dir: 'right', d: `M ${cx + 30} ${cy} l ${-s} ${-s} v ${s * 2} Z` },
  ]
})

function buttonClass(id: number): string {
  const parts = ['mpad__btn']
  if (props.pressed.has(id)) parts.push('is-active')
  else if (props.tested.has(id)) parts.push('is-tested')
  if (id >= 3 && props.presentButtons <= 3) parts.push('is-absent')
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
let accent = '#6366f1'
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

function draw(now: number): void {
  raf = requestAnimationFrame(draw)
  if (!running) return
  const c = canvas.value
  if (!c) return
  const ctx = c.getContext('2d')
  if (!ctx) return
  const dpr = window.devicePixelRatio || 1
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, c.width / dpr, c.height / dpr)
  const w = c.width / dpr
  const h = c.height / dpr

  // prune
  trail = trail.filter((p) => now - p.t <= TRAIL_MS).slice(-MAX_POINTS)

  if (reduced.value) {
    const last = trail[trail.length - 1]
    if (last) {
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(last.x, last.y, 4, 0, Math.PI * 2)
      ctx.fill()
    }
    return
  }

  for (let i = 1; i < trail.length; i += 1) {
    const a = trail[i - 1]!
    const b = trail[i]!
    const age = (now - b.t) / TRAIL_MS
    const alpha = Math.max(0, 1 - age)
    ctx.strokeStyle = hexAlpha(accent, alpha * 0.7)
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
  }
  const last = trail[trail.length - 1]
  if (last) {
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.arc(last.x, last.y, 3.5, 0, Math.PI * 2)
    ctx.fill()
  }
  void w
  void h
}

function hexAlpha(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return `rgba(99,102,241,${alpha})`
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
}

defineExpose({ addPoints })

function onVisibility(): void {
  running = !document.hidden
}

onMounted(() => {
  readAccent()
  resize()
  ro = new ResizeObserver(resize)
  if (pad.value) ro.observe(pad.value)
  themeObs = new MutationObserver(readAccent)
  themeObs.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  })
  document.addEventListener('visibilitychange', onVisibility)
  raf = requestAnimationFrame(draw)
})

onUnmounted(() => {
  cancelAnimationFrame(raf)
  ro?.disconnect()
  themeObs?.disconnect()
  document.removeEventListener('visibilitychange', onVisibility)
})

watch(reduced, () => {
  /* frame loop reads reduced.value each frame */
})
</script>

<style scoped>
.mpad {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 320px;
  border-radius: var(--radius-lg);
  background:
    radial-gradient(circle at 50% 30%, var(--color-accent-soft), transparent 60%),
    linear-gradient(var(--color-border) 1px, transparent 1px) 0 0 / 100% 24px,
    linear-gradient(90deg, var(--color-border) 1px, transparent 1px) 0 0 / 24px 100%,
    var(--color-surface-2);
  overflow: hidden;
  touch-action: none;
  cursor: crosshair;
}
.mpad__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.mpad__diagram {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  height: min(78%, 420px);
  width: auto;
  max-width: 80%;
}
.mpad__body {
  fill: var(--color-surface-1);
  stroke: var(--color-border-strong);
  stroke-width: 1.5;
}
.mpad__btn {
  fill: var(--color-surface-1);
  stroke: var(--color-border-strong);
  stroke-width: 1.5;
  transition:
    fill var(--dur-1) var(--ease-out),
    stroke var(--dur-1) var(--ease-out);
}
.mpad__btn.is-tested {
  fill: var(--color-accent-soft);
  stroke: var(--color-accent-line);
}
.mpad__btn.is-active {
  fill: var(--color-accent);
  stroke: var(--color-accent);
}
.mpad__btn.is-absent {
  display: none;
}
.mpad__wheel {
  fill: var(--color-surface-3);
  stroke: var(--color-border-strong);
  stroke-width: 1.5;
}
.mpad__wheel.is-active {
  fill: var(--color-accent);
  stroke: var(--color-accent);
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
  bottom: var(--sp-3);
  left: 50%;
  transform: translateX(-50%);
  font-size: var(--fs-xs);
  color: var(--color-text-3);
  background: var(--color-surface-1);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: var(--sp-1) var(--sp-2);
}
@media (prefers-reduced-motion: reduce) {
  .mpad__btn,
  .mpad__arrow path {
    transition: none;
  }
}
</style>