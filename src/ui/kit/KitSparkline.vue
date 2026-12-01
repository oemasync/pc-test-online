<template>
  <svg
    class="kit-sparkline"
    :width="width"
    :height="height"
    :viewBox="`0 0 ${width} ${height}`"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
  >
    <defs>
      <linearGradient
        v-if="fill"
        :id="gradId"
        x1="0"
        y1="0"
        x2="0"
        y2="1"
      >
        <stop
          offset="0%"
          :stop-color="strokeColor"
          stop-opacity="0.25"
        />
        <stop
          offset="100%"
          :stop-color="strokeColor"
          stop-opacity="0"
        />
      </linearGradient>
    </defs>
    <path
      v-if="fill && points"
      :d="areaPath"
      :fill="`url(#${gradId})`"
      stroke="none"
    />
    <polyline
      v-if="points"
      :points="points"
      fill="none"
      :stroke="strokeColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    values: number[]
    width?: number
    height?: number
    tone?: 'default' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'data-1' | 'data-2' | 'data-3'
    fill?: boolean
    min?: number
    max?: number
    label?: string
  }>(),
  {
    width: 120,
    height: 32,
    tone: 'accent',
    fill: false,
    min: undefined,
    max: undefined,
    label: undefined,
  },
)

const gradId = 'spark-' + Math.random().toString(36).slice(2, 9)

const toneColor = {
  default: 'var(--color-text)',
  accent: 'var(--color-accent)',
  success: 'var(--color-success)',
  warning: 'var(--color-warning-fill)',
  danger: 'var(--color-danger)',
  info: 'var(--color-info)',
  'data-1': 'var(--color-data-1)',
  'data-2': 'var(--color-data-2)',
  'data-3': 'var(--color-data-3)',
}
const strokeColor = computed(() => toneColor[props.tone])

const domain = computed(() => {
  const vals = props.values.length ? props.values : [0]
  const mn = props.min !== undefined ? props.min : Math.min(...vals)
  const mx = props.max !== undefined ? props.max : Math.max(...vals)
  const range = mx - mn || 1
  return { mn, mx, range }
})

const points = computed(() => {
  const vals = props.values
  if (!vals.length) return ''
  const { mn, range } = domain.value
  const n = vals.length
  const step = n > 1 ? props.width / (n - 1) : 0
  return vals
    .map((v, i) => {
      const x = n > 1 ? i * step : props.width / 2
      const y = props.height - ((v - mn) / range) * props.height
      return `${x.toFixed(2)},${y.toFixed(2)}`
    })
    .join(' ')
})

const areaPath = computed(() => {
  if (!props.values.length) return ''
  const { mn, range } = domain.value
  const vals = props.values
  const n = vals.length
  const step = n > 1 ? props.width / (n - 1) : 0
  const pts = vals.map((v, i) => {
    const x = n > 1 ? i * step : props.width / 2
    const y = props.height - ((v - mn) / range) * props.height
    return `${x.toFixed(2)},${y.toFixed(2)}`
  })
  const first = pts[0]?.split(',')[0] ?? '0'
  const last = pts[pts.length - 1]?.split(',')[0] ?? '0'
  return `M ${first},${props.height} L ${pts.join(' L ')} L ${last},${props.height} Z`
})
</script>

<style scoped>
.kit-sparkline {
  display: block;
}
</style>

