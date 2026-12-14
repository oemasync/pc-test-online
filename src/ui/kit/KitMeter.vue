<template>
  <meter
    :class="['kit-meter', `kit-meter--${height}`]"
    :min="min"
    :max="max"
    :value="value"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :aria-valuenow="value"
    :aria-label="label"
  >
    <div class="kit-meter__track" aria-hidden="true">
      <template v-if="segments && segments > 1">
        <span
          v-for="i in segments"
          :key="i"
          class="kit-meter__cell"
          :class="[
            { 'kit-meter__cell--on': i <= filledCells },
            i <= filledCells ? `kit-meter__cell--${activeTone}` : '',
          ]"
        />
      </template>
      <div
        v-else
        class="kit-meter__fill"
        :class="`kit-meter__fill--${activeTone}`"
        :style="{ width: pct + '%' }"
      />
      <span
        v-if="peak !== undefined && peak !== null"
        class="kit-meter__peak"
        :style="{ left: peakPct + '%' }"
      />
    </div>
    <div v-if="showValue" class="kit-meter__value">
      {{ formattedValue }}<span v-if="unit" class="kit-meter__unit">{{ unit }}</span>
    </div>
  </meter>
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
    peak?: number
    segments?: number
    zones?: Zone[]
    label: string
    showValue?: boolean
    unit?: string
    height?: 'sm' | 'md' | 'lg'
  }>(),
  {
    min: 0,
    max: 100,
    showValue: false,
    height: 'md',
    peak: undefined,
    segments: undefined,
    zones: undefined,
    unit: undefined,
  },
)

const pct = computed(() => {
  const range = props.max - props.min
  if (range <= 0) return 0
  const v = Math.min(props.max, Math.max(props.min, props.value))
  return ((v - props.min) / range) * 100
})

const peakPct = computed(() => {
  if (props.peak === undefined || props.peak === null) return 0
  const range = props.max - props.min
  if (range <= 0) return 0
  const v = Math.min(props.max, Math.max(props.min, props.peak))
  return ((v - props.min) / range) * 100
})

const activeTone = computed(() => {
  if (!props.zones || !props.zones.length) return 'default'
  let tone: Zone['tone'] | 'default' = 'default'
  for (const z of props.zones) {
    if (props.value >= z.from) tone = z.tone
  }
  return tone
})

const filledCells = computed(() => {
  if (!props.segments || props.segments <= 1) return 0
  return Math.round((pct.value / 100) * props.segments)
})

const formattedValue = computed(() => {
  if (Number.isInteger(props.value)) return props.value
  return props.value.toFixed(1)
})
</script>

<style scoped>
.kit-meter {
  /* native <meter>: reset UA appearance, keep flex stack */
  appearance: none;
  background: transparent;
  border: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--sp-1-5);
}
.kit-meter__track {
  position: relative;
  width: 100%;
  border-radius: var(--radius-pill);
  background: var(--color-surface-4);
  overflow: hidden;
}
.kit-meter--sm .kit-meter__track {
  height: 6px;
}
.kit-meter--md .kit-meter__track {
  height: 10px;
}
.kit-meter--lg .kit-meter__track {
  height: 18px;
}
.kit-meter__fill {
  height: 100%;
  border-radius: var(--radius-pill);
  transition: width var(--dur-1) var(--ease-out);
  background: var(--color-accent);
}
.kit-meter__cell {
  display: inline-block;
  flex: 1 1 0;
  height: 100%;
  border-radius: 2px;
  background: var(--color-surface-4);
}
/* Lit cells take their colour from a tone class, not an inline var(): an
   inline `background: var(--color-success)` on a 4 Hz-updating meter never
   paints (the value stays at the unlit colour), which made a 32-cell lit
   meter look completely dark. No transition either: a level meter must show
   the level it has, not the one it is easing from. */
.kit-meter__cell--success {
  background: var(--color-success);
}
.kit-meter__cell--warning {
  /* K6: a meter cell is a fill/graphic, so it uses the ≥3:1 graphic tone. */
  background: var(--color-warning-fill);
}
.kit-meter__cell--danger {
  background: var(--color-danger);
}
.kit-meter__cell--default {
  background: var(--color-accent);
}
.kit-meter__track:has(.kit-meter__cell) {
  display: flex;
  gap: 2px;
  background: transparent;
}
.kit-meter__peak {
  position: absolute;
  top: -2px;
  bottom: -2px;
  width: 2px;
  background: var(--color-text);
  border-radius: 1px;
  transform: translateX(-50%);
}
.kit-meter__value {
  font-family: var(--font-mono);
  font-size: var(--fs-sm);
  color: var(--color-text-2);
  font-variant-numeric: tabular-nums;
}
.kit-meter__unit {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
  margin-left: var(--sp-1);
}
@media (prefers-reduced-motion: reduce) {
  .kit-meter__fill,
  .kit-meter__cell {
    transition: none;
  }
}
</style>
