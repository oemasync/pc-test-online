<template>
  <div
    class="kit-metric"
    :class="[
      `kit-metric--${size}`,
      `kit-metric--${align}`,
      `kit-metric--tone-${tone}`,
    ]"
    role="group"
    :aria-label="label"
  >
    <span class="kit-metric__label">{{ label }}</span>
    <span class="kit-metric__value">
      <span class="kit-metric__number">{{ displayValue }}</span>
      <span
        v-if="unit"
        class="kit-metric__unit"
      >{{ unit }}</span>
    </span>
    <span
      v-if="hint"
      class="kit-metric__hint"
    >{{ hint }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    label: string
    value: string | number | null
    unit?: string
    hint?: string
    tone?: 'default' | 'accent' | 'success' | 'warning' | 'danger'
    size?: 'sm' | 'md' | 'lg' | 'xl'
    align?: 'start' | 'center'
  }>(),
  {
    tone: 'default',
    size: 'md',
    align: 'start',
    unit: undefined,
    hint: undefined,
  },
)

const displayValue = computed(() => (props.value === null ? '—' : props.value))
</script>

<style scoped>
.kit-metric {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
}
.kit-metric--center {
  align-items: center;
  text-align: center;
}
.kit-metric__label {
  font-size: var(--fs-xs);
  letter-spacing: var(--ls-wide);
  text-transform: uppercase;
  color: var(--color-text-3);
  font-weight: var(--fw-medium);
}
.kit-metric__value {
  display: flex;
  align-items: baseline;
  gap: var(--sp-1-5);
}
.kit-metric--center .kit-metric__value {
  justify-content: center;
}
.kit-metric__number {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-weight: var(--fw-medium);
  line-height: var(--lh-tight);
  color: var(--color-text);
}
.kit-metric--sm .kit-metric__number {
  font-size: var(--fs-lg);
}
.kit-metric--md .kit-metric__number {
  font-size: var(--fs-2xl);
}
.kit-metric--lg .kit-metric__number {
  font-size: var(--fs-3xl);
}
.kit-metric--xl .kit-metric__number {
  font-size: var(--fs-4xl);
}
.kit-metric__unit {
  font-family: var(--font-mono);
  font-size: var(--fs-sm);
  color: var(--color-text-3);
}
.kit-metric--tone-accent .kit-metric__number {
  color: var(--color-accent-text);
}
.kit-metric--tone-success .kit-metric__number {
  color: var(--color-success);
}
.kit-metric--tone-warning .kit-metric__number {
  color: var(--color-warning);
}
.kit-metric--tone-danger .kit-metric__number {
  color: var(--color-danger);
}
.kit-metric__hint {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
</style>

