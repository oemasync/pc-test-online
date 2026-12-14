<template>
  <div class="kit-ring" :style="{ width: size + 'px', height: size + 'px' }">
    <progress
      class="kit-ring__native"
      :value="Math.round(progress * 100)"
      max="100"
      :aria-label="label"
    />
    <svg :width="size" :height="size" :viewBox="`0 0 ${size} ${size}`" aria-hidden="true">
      <circle
        class="kit-ring__track"
        :cx="center"
        :cy="center"
        :r="radius"
        :stroke-width="stroke"
        fill="none"
      />
      <circle
        class="kit-ring__fill"
        :cx="center"
        :cy="center"
        :r="radius"
        :stroke-width="stroke"
        fill="none"
        :stroke="fillColor"
        :stroke-dasharray="circumference"
        :stroke-dashoffset="offset"
        stroke-linecap="round"
      />
    </svg>
    <div class="kit-ring__center">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    progress: number
    size?: number
    stroke?: number
    tone?: 'default' | 'accent' | 'success' | 'warning' | 'danger' | 'info'
    label: string
  }>(),
  {
    size: 44,
    stroke: 4,
    tone: 'accent',
  },
)

const center = computed(() => props.size / 2)
const radius = computed(() => props.size / 2 - props.stroke / 2)
const circumference = computed(() => 2 * Math.PI * radius.value)
const offset = computed(() => circumference.value * (1 - Math.min(1, Math.max(0, props.progress))))

const toneColor = {
  default: 'var(--color-text)',
  accent: 'var(--color-accent)',
  success: 'var(--color-success)',
  warning: 'var(--color-warning-fill)',
  danger: 'var(--color-danger)',
  info: 'var(--color-info)',
}
const fillColor = computed(() => toneColor[props.tone])
</script>

<style scoped>
.kit-ring {
  position: relative;
  display: inline-block;
}
.kit-ring__native {
  /* the ring SVG is the visual; the native element carries the semantics */
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  pointer-events: none;
}
.kit-ring svg {
  transform: rotate(-90deg);
  transform-origin: 50% 50%;
}
.kit-ring__track {
  stroke: var(--color-surface-4);
}
.kit-ring__fill {
  transition: stroke-dashoffset var(--dur-2) var(--ease-out);
}
.kit-ring__center {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
@media (prefers-reduced-motion: reduce) {
  .kit-ring__fill {
    transition: none;
  }
}
</style>
