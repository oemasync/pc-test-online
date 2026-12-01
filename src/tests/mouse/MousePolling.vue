<template>
  <div class="mtr">
    <div class="mtr__grid">
      <KitGauge
        :value="gaugeValue"
        :min="0"
        :max="8000"
        :label="t('tests.mouse.pollingRate')"
        unit="Hz"
        :size="150"
        :tone="gaugeTone"
        :caption="nearestLabel"
      />
      <div class="mtr__side">
        <KitSparkline
          :values="series"
          :width="220"
          :height="56"
          tone="accent"
          fill
          :label="t('tests.mouse.sparklineLabel')"
        />
        <dl class="mtr__stats">
          <div class="mtr__stat">
            <dt>{{ t('tests.mouse.nearestRate') }}</dt>
            <dd
              class="mtr__num"
              data-testid="nearest-rate"
            >
              {{ nearestRate === null ? '—' : nearestRate }}
            </dd>
          </div>
          <div class="mtr__stat">
            <dt>{{ t('tests.mouse.samples') }}</dt>
            <dd
              class="mtr__num"
              data-testid="polling-samples"
            >
              {{ samples }}
            </dd>
          </div>
          <div class="mtr__stat">
            <dt>{{ t('tests.mouse.median') }}</dt>
            <dd
              class="mtr__num"
              data-testid="polling-rate"
            >
              {{ medianText }}
            </dd>
          </div>
        </dl>
      </div>
    </div>
    <p class="mtr__hint">
      {{ t('tests.mouse.pollingHint') }}
    </p>
    <p class="mtr__caveat">
      {{ t('tests.mouse.pollingCaveat') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import KitGauge from '@/ui/kit/KitGauge.vue'
import KitSparkline from '@/ui/kit/KitSparkline.vue'

const props = defineProps<{
  medianHz: number | null
  nearestRate: number | null
  samples: number
  series: number[]
}>()

const { t, locale } = useI18n()

const gaugeValue = computed(() => Math.min(8000, Math.max(0, props.medianHz ?? 0)))
const gaugeTone = computed(() => {
  if (props.medianHz === null) return 'default'
  if (props.nearestRate !== null && props.nearestRate >= 1000) return 'success'
  return 'accent'
})
const nearestLabel = computed(() =>
  props.nearestRate === null ? '—' : `${props.nearestRate} Hz`,
)
const medianText = computed(() =>
  props.medianHz === null
    ? '—'
    : new Intl.NumberFormat(locale.value, { maximumFractionDigits: 0 }).format(props.medianHz),
)
</script>

<style scoped>
.mtr {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}
.mtr__grid {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--sp-5);
  align-items: center;
}
.mtr__side {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  min-width: 0;
}
.mtr__stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-4);
  margin: 0;
}
.mtr__stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.mtr__stat dt {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.mtr__num {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
  font-weight: var(--fw-semibold);
  font-variant-numeric: tabular-nums;
  color: var(--color-text);
}
.mtr__hint {
  font-size: var(--fs-sm);
  color: var(--color-text-2);
}
.mtr__caveat {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
  max-width: 70ch;
}
@media (max-width: 640px) {
  .mtr__grid {
    grid-template-columns: 1fr;
    justify-items: center;
  }
}
</style>