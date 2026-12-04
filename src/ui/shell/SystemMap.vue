<template>
  <div
    class="system-map"
    :class="{ 'system-map--still': reduced }"
  >
    <svg
      class="system-map__svg"
      viewBox="0 0 400 400"
      aria-hidden="true"
    >
      <defs>
        <radialGradient
          id="sm-core-glow"
          cx="50%"
          cy="50%"
          r="50%"
        >
          <stop
            offset="0%"
            class="system-map__glow-stop system-map__glow-stop--inner"
          />
          <stop
            offset="100%"
            class="system-map__glow-stop system-map__glow-stop--outer"
          />
        </radialGradient>
        <linearGradient
          id="sm-arc"
          x1="0"
          y1="0"
          x2="1"
          y2="1"
        >
          <stop
            offset="0%"
            class="system-map__arc-stop system-map__arc-stop--1"
          />
          <stop
            offset="55%"
            class="system-map__arc-stop system-map__arc-stop--3"
          />
          <stop
            offset="100%"
            class="system-map__arc-stop system-map__arc-stop--4"
          />
        </linearGradient>
      </defs>
      <circle
        cx="200"
        cy="200"
        r="120"
        fill="url(#sm-core-glow)"
      />
      <circle
        class="system-map__orbit"
        cx="200"
        cy="200"
        r="112"
      />
      <circle
        class="system-map__orbit system-map__orbit--outer"
        cx="200"
        cy="200"
        r="172"
      />
      <g class="system-map__spin">
        <circle
          class="system-map__orbit-dash"
          cx="200"
          cy="200"
          r="142"
        />
      </g>
      <line
        v-for="n in nodes"
        :key="`l-${n.id}`"
        class="system-map__link"
        :class="`system-map__link--${n.status}`"
        x1="200"
        y1="200"
        :x2="n.x"
        :y2="n.y"
      />
      <circle
        class="system-map__core-track"
        cx="200"
        cy="200"
        r="62"
      />
      <circle
        class="system-map__core-arc"
        cx="200"
        cy="200"
        r="62"
        :stroke-dasharray="`${arcLen} ${CIRC}`"
        :stroke-opacity="arcLen === 0 ? 0 : 1"
        transform="rotate(-90 200 200)"
      />
    </svg>

    <div class="system-map__core">
      <span class="system-map__core-value">{{ coreValue }}</span>
      <span class="system-map__core-label">{{ coreLabel }}</span>
    </div>

    <router-link
      v-for="n in nodes"
      :key="n.id"
      :to="`/test/${n.id}`"
      class="system-map__node"
      :class="[`system-map__node--${n.status}`, { 'system-map__node--blocked': !n.usable }]"
      :style="{
        left: `${(n.x / 400) * 100}%`,
        top: `${(n.y / 400) * 100}%`,
        '--pop-delay': `${n.index * 45}ms`,
        '--pulse-delay': `${n.pulse * 2.4}s`,
        '--tip-shift': tipShift(n.x),
      }"
      :aria-label="`${n.title}: ${t(`status.${n.status}`)}`"
    >
      <component
        :is="n.icon"
        :size="18"
      />
      <span class="system-map__tip">{{ n.title }}</span>
    </router-link>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useModuleStates } from './useModuleStates'
import { useReducedMotion } from '@/lib/useReducedMotion'

const props = defineProps<{ score: number | null }>()

const { t } = useI18n()
const { modules, statusOf, isUsable, prog } = useModuleStates()
const { reduced } = useReducedMotion()

const CIRC = 2 * Math.PI * 62

const nodes = computed(() => {
  const inner = modules.slice(0, 5)
  const outer = modules.slice(5)
  const place = (list: typeof modules, radius: number, offset: number, start: number) =>
    list.map((m, i) => {
      const angle = offset + (i / list.length) * Math.PI * 2
      return {
        id: m.id,
        index: start + i,
        icon: m.icon,
        title: t(m.titleKey),
        status: statusOf(m.id),
        usable: isUsable(m),
        x: 200 + Math.cos(angle) * radius,
        y: 200 + Math.sin(angle) * radius,
        // Evenly spaced per ring, and the two rings interleave: node k breathes
        // at k * 2.4s / nodes, so neighbours never dip together.
        pulse: (start + i) / Math.max(1, modules.length),
      }
    })
  return [...place(inner, 112, -Math.PI / 2, 0), ...place(outer, 172, -Math.PI / 2 + Math.PI / outer.length, inner.length)]
})

/**
 * W5 visual H: how far the tooltip of a node at viewBox x must slide back so it
 * stays inside the map. The map is 460px wide at most and the tooltip is about
 * 90px, so anything within 15% of either edge (EDGE = 60 of 400 viewBox units)
 * would be clipped by the hero's overflow:hidden. Inside that band the shift is
 * 0; across the band it ramps at 1.6px per viewBox unit and is clamped to MAX =
 * 52px, which is roughly half the tooltip width, so a node on the edge cannot
 * push the tooltip out of the other side.
 */
function tipShift(x: number): string {
  const EDGE = 60
  const MAX = 52
  if (x >= EDGE && x <= 400 - EDGE) return '0px'
  const px = x < EDGE ? -(EDGE - x) * 1.6 : (400 - EDGE - x) * 1.6
  const clamped = Math.max(-MAX, Math.min(MAX, px))
  return `${clamped.toFixed(1)}px`
}

const arcLen = computed(() => {
  const ratio = props.score !== null ? props.score / 100 : prog.value.ratio
  return Math.max(0, Math.min(1, ratio)) * CIRC
})
const coreValue = computed(() => (props.score !== null ? String(props.score) : `${prog.value.done}/${prog.value.total}`))
const coreLabel = computed(() => (props.score !== null ? t('home.map.health') : t('home.map.tested')))
</script>

<style scoped>
.system-map {
  position: relative;
  width: 100%;
  max-width: 460px;
  aspect-ratio: 1;
  margin-inline: auto;
}
.system-map__svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.system-map__orbit {
  fill: none;
  stroke: var(--color-border-strong);
  stroke-width: 1;
}
.system-map__orbit--outer {
  stroke: var(--color-border);
}
.system-map__orbit-dash {
  fill: none;
  stroke: var(--color-accent-line);
  stroke-width: 1;
  stroke-dasharray: 2 10;
}
.system-map__spin {
  transform-origin: 200px 200px;
  animation: sm-spin 60s linear infinite;
}
.system-map__link {
  stroke: var(--color-border);
  stroke-width: 1;
  stroke-dasharray: 3 5;
}
.system-map__link--passed {
  stroke: var(--color-success-line);
  stroke-dasharray: none;
}
.system-map__link--failed {
  stroke: var(--color-danger-line);
  stroke-dasharray: none;
}
.system-map__link--running {
  stroke: var(--color-info-line);
}
.system-map__glow-stop--inner { stop-color: var(--color-accent); stop-opacity: 0.45; }
.system-map__glow-stop--outer { stop-color: var(--color-accent); stop-opacity: 0; }
.system-map__arc-stop--1 { stop-color: var(--color-data-1); }
.system-map__arc-stop--3 { stop-color: var(--color-data-3); }
.system-map__arc-stop--4 { stop-color: var(--color-data-4); }
.system-map__core-track {
  fill: var(--color-surface-1);
  stroke: var(--color-surface-4);
  stroke-width: 8;
}
.system-map__core-arc {
  fill: none;
  stroke: url(#sm-arc);
  stroke-width: 8;
  stroke-linecap: round;
  transition: stroke-dasharray var(--dur-4) var(--ease-out);
}
.system-map__core {
  position: absolute;
  left: 50%;
  top: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.system-map__core-value {
  font-family: var(--font-mono);
  font-size: clamp(1.4rem, 3vw, 2rem);
  font-weight: var(--fw-bold);
  letter-spacing: -0.04em;
  color: var(--color-text);
  line-height: 1;
}
.system-map__core-label {
  margin-top: var(--sp-1);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-semibold);
  letter-spacing: var(--ls-wide);
  text-transform: uppercase;
  color: var(--color-text-3);
}
.system-map__node {
  position: absolute;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin: -22px 0 0 -22px;
  border: 1px solid var(--color-border-strong);
  border-radius: 50%;
  background: var(--color-surface-1);
  color: var(--color-text-2);
  box-shadow: var(--shadow-2);
  text-decoration: none;
  transition: transform var(--dur-2) var(--ease-spring), border-color var(--dur-2) var(--ease-out),
    color var(--dur-2) var(--ease-out), box-shadow var(--dur-2) var(--ease-out);
  animation:
    sm-pop var(--dur-4) var(--ease-spring) var(--pop-delay, 0ms) both,
    sm-breathe 7.2s var(--ease-in-out) var(--pulse-delay, 0s) infinite;
}
.system-map__node:hover,
.system-map__node:focus-visible {
  transform: scale(1.12);
  border-color: var(--color-accent-line);
  color: var(--color-accent-text);
  text-decoration: none;
  z-index: 2;
}
.system-map__node--running {
  border-color: var(--color-info);
  color: var(--color-info);
  box-shadow: 0 0 0 4px var(--color-info-soft), var(--shadow-2);
}
.system-map__node--passed {
  border-color: var(--color-success);
  color: var(--color-success);
  box-shadow: 0 0 0 4px var(--color-success-soft), var(--shadow-2);
}
.system-map__node--failed {
  border-color: var(--color-danger);
  color: var(--color-danger);
  box-shadow: 0 0 0 4px var(--color-danger-soft), var(--shadow-2);
}
.system-map__node--skipped {
  border-color: var(--color-warning-line);
  color: var(--color-warning);
}
/* H5: an unavailable module is marked, not dimmed — the icon stays fully
   visible and a small neutral dot carries the state. */
.system-map__node--blocked {
  border-style: dashed;
  color: var(--color-text-2);
  box-shadow: none;
}
.system-map__node--blocked::after {
  content: '';
  position: absolute;
  top: -2px;
  right: -2px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-text-4);
  box-shadow: 0 0 0 2px var(--color-surface-1);
}
.system-map__tip {
  position: absolute;
  top: calc(100% + 6px);
  left: 50%;
  /* W5 visual H: the hero clips with overflow:hidden, so an edge node's centred
     tooltip was cut in half at 390px. --tip-shift slides the tooltip back inside
     for the nodes near the left and right edges. */
  transform: translateX(calc(-50% + var(--tip-shift, 0px)));
  padding: 2px var(--sp-1-5);
  border-radius: var(--radius-xs);
  background: var(--color-surface-3);
  border: 1px solid var(--color-border);
  color: var(--color-text);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-medium);
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--dur-1) var(--ease-out);
}
.system-map__node:hover .system-map__tip,
.system-map__node:focus-visible .system-map__tip {
  opacity: 1;
}
@keyframes sm-spin {
  to {
    transform: rotate(360deg);
  }
}
/* H5: the idle breathe animates the ring, never the icon — an opacity dip is
   what made the Touch node look faded, and every node's icon must stay fully
   visible. */
@keyframes sm-breathe {
  0%,
  100% {
    box-shadow: var(--shadow-2);
  }
  50% {
    box-shadow: var(--shadow-3);
  }
}
@keyframes sm-pop {
  from {
    opacity: 0;
    transform: scale(0.6);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
.system-map--still .system-map__spin,
.system-map--still .system-map__node {
  animation: none;
  opacity: 1;
}
@media (prefers-reduced-motion: reduce) {
  .system-map__spin,
  .system-map__node {
    animation: none;
    opacity: 1;
  }
  .system-map__node:hover,
  .system-map__node:focus-visible {
    transform: none;
  }
}
</style>
