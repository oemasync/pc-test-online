<template>
  <div
    class="kit-gauge"
    :style="{ width: size + 'px', height: size + 'px' }"
  >
    <svg
      :width="size"
      :height="size"
      :viewBox="`0 0 ${size} ${size}`"
      role="meter"
      :aria-valuemin="min"
      :aria-valuemax="max"
      :aria-valuenow="value"
      :aria-label="label"
    >
      <circle
        class="kit-gauge__track"
        :cx="center"
        :cy="center"
        :r="radius"
        :stroke-width="stroke"
        fill="none"
      />
      <circle
        class="kit-gauge__fill"
        :cx="center"
        :cy="center"
        :r="radius"
        :stroke-width="stroke"
        fill="none"
        :stroke="fillColor"
        :stroke-dasharray="`${arc} ${full}`"
        :stroke-dashoffset="offset"
        stroke-linecap="round"
      />
    </svg>
    <div class="kit-gauge__center">
      <span class="kit-gauge__value">{{ formatted }}</span>
      <span
        v-if="unit"
        class="kit-gauge__unit"
      >{{ unit }}</span>
      <span class="kit-gauge__label">{{ label }}</span>
      <span
        v-if="caption"
        class="kit-gauge__caption"
      >{{ caption }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Zone {
  from: number
  tone: 'success' | 'warning' | 'danger'
}

const props = withDefaults(
  defineProps<{
    value: number
    min?: number
    max?: number
    label: string
    unit?: string
    size?: number
    tone?: 'default' | 'accent' | 'success' | 'warning' | 'danger'
    zones?: Zone[]
    decimals?: number
    caption?: string
  }>(),
  {
    min: 0,
    max: 100,
    size: 160,
    tone: 'accent',
    unit: undefined,
    zones: undefined,
    caption: undefined,
    decimals: 0,
  },
)

const stroke = 10

const center = computed(() => props.size / 2)
const radius = computed(() => props.size / 2 - stroke / 2 - 4)
const full = computed(() => 2 * Math.PI * radius.value)
const arc = computed(() => full.value * 0.75)

const pct = computed(() => {
  const range = props.max - props.min
  if (range <= 0) return 0
  const v = Math.min(props.max, Math.max(props.min, props.value))
  return ((v - props.min) / range) * 100
})

const offset = computed(() => arc.value * (1 - pct.value / 100))

const toneColor = {
  default: 'var(--color-text)',
  accent: 'var(--color-accent)',
  success: 'var(--color-success)',
  warning: 'var(--color-warning-fill)',
  danger: 'var(--color-danger)',
}

const activeTone = computed(() => {
  if (!props.zones || !props.zones.length) return props.tone
  let t: Zone['tone'] | 'default' = 'default'
  for (const z of props.zones) {
    if (props.value >= z.from) t = z.tone
  }
  // if default, use accent? keep
  return t === 'default' ? props.tone : t
})

const fillColor = computed(() => toneColor[activeTone.value as keyof typeof toneColor] ?? toneColor.accent)

const formatted = computed(() => props.value.toFixed(props.decimals))
</script>

<style scoped>
.kit-gauge {
  position: relative;
  display: inline-block;
}
.kit-gauge svg {
  transform: rotate(-135deg);
  transform-origin: 50% 50%;
}
.kit-gauge__track {
  stroke: var(--color-surface-4);
}
.kit-gauge__fill {
  transition: stroke-dashoffset var(--dur-3) var(--ease-out);
}
.kit-gauge__center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  pointer-events: none;
}
.kit-gauge__value {
  font-family: var(--font-mono);
  font-size: var(--fs-2xl);
  font-weight: var(--fw-medium);
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
  line-height: var(--lh-tight);
}
.kit-gauge__unit {
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.kit-gauge__label {
  font-size: var(--fs-xs);
  letter-spacing: var(--ls-wide);
  text-transform: uppercase;
  color: var(--color-text-3);
  margin-top: var(--sp-1);
}
.kit-gauge__caption {
  font-size: var(--fs-xs);
  color: var(--color-text-2);
  margin-top: var(--sp-0-5);
}
@media (prefers-reduced-motion: reduce) {
  .kit-gauge__fill {
    transition: none;
  }
}
</style>

