<template>
  <div class="vu">
    <div class="vu__head">
      <span class="vu__readout level-meter__readout">{{ readout }}</span>
      <span class="vu__peak">{{ peakText }}</span>
    </div>

    <KitMeter
      :value="level"
      :min="-60"
      :max="0"
      :peak="peak"
      :segments="40"
      :zones="zones"
      :height="'lg'"
      :label="t('tests.microphone.levelLabel')"
    />

    <div class="vu__scale" aria-hidden="true">
      <span
        v-for="tick in ticks"
        :key="tick"
        class="vu__tick"
        :style="{ left: tickPosition(tick) + '%' }"
        >{{ tick }}</span
      >
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import KitMeter from '@/ui/kit/KitMeter.vue'
import { DBFS_FLOOR, clampDbfs } from './logic'

defineOptions({ name: 'LevelMeter' })

const props = defineProps<{
  dbfs: number
  peakDbfs: number
  noiseFloorDbfs: number | null
  clipEvents: number
}>()

const { t } = useI18n()

const TICKS = [-60, -48, -36, -24, -18, -12, -6, -3, 0]
const MIN = -60

const zones = [
  { from: -60, tone: 'success' as const },
  { from: -18, tone: 'warning' as const },
  { from: -6, tone: 'danger' as const },
]

const level = computed(() => Math.max(MIN, clampDbfs(props.dbfs)))
const peak = computed(() => Math.max(MIN, clampDbfs(props.peakDbfs)))
const ticks = computed(() => TICKS)

// The readout and the meter must never disagree. Both derive from `level`, so
// a number on screen always has lit cells behind it: below the meter's floor
// the readout says '—' instead of naming a level the bar cannot show. The unit
// is part of the value, so an empty reading carries no unit either (M3).
const readout = computed(() => {
  if (level.value <= MIN) return '—'
  return `${level.value.toFixed(1)} dBFS`
})

const peakText = computed(() => {
  const value = clampDbfs(props.peakDbfs)
  if (value <= DBFS_FLOOR) return `${t('tests.microphone.peakLabel')} —`
  return `${t('tests.microphone.peakLabel')} ${value.toFixed(1)} dBFS`
})

function tickPosition(tick: number): number {
  return ((tick - MIN) / -MIN) * 100
}
</script>

<style scoped>
.vu {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  width: 100%;
}
.vu__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-3);
}
.vu__readout {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-3xl);
  font-weight: var(--fw-semibold);
  letter-spacing: var(--ls-tight);
  color: var(--color-text);
  line-height: var(--lh-tight);
}
.vu__peak {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-xs);
  color: var(--color-text-3);
  white-space: nowrap;
}
.vu__scale {
  position: relative;
  height: var(--sp-4);
  margin-top: var(--sp-1);
}
.vu__tick {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  /* --color-text-4 is decorative-only (2.56:1 in light); tick labels are text. */
  color: var(--color-text-3);
  font-variant-numeric: tabular-nums;
}
.vu__tick:first-child {
  transform: none;
}
.vu__tick:last-child {
  transform: translateX(-100%);
}

/* M2-audio: at 390px nine ticks crowd (the -6/0 pair overlaps the peak text
   row). Keep the readout, drop the numeric scale; the zones still read. */
@media (max-width: 480px) {
  .vu__scale {
    display: none;
  }
  .vu__head {
    flex-wrap: wrap;
  }
  .vu__peak {
    white-space: normal;
  }
  .vu__readout {
    font-size: var(--fs-2xl);
  }
}
</style>
