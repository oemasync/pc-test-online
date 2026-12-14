<template>
  <fieldset
    class="kit-metric"
    :class="[`kit-metric--${size}`, `kit-metric--${align}`, `kit-metric--tone-${tone}`]"
    :aria-label="label"
  >
    <span class="kit-metric__label">{{ label }}</span>
    <span class="kit-metric__value">
      <span class="kit-metric__number">{{ displayValue }}</span>
      <span v-if="unit" class="kit-metric__unit">{{ unit }}</span>
    </span>
    <span v-if="hint" class="kit-metric__hint">{{ hint }}</span>
  </fieldset>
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
  /* native <fieldset> (was role=group): reset UA border/padding/margin */
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  min-width: 0;
}
.kit-metric--center {
  align-items: center;
  text-align: center;
}
.kit-metric__label {
  font-size: var(--fs-xs);
  font-weight: var(--fw-medium);
  color: var(--color-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.kit-metric__value {
  display: flex;
  align-items: baseline;
  gap: var(--sp-1);
  min-width: 0;
}
.kit-metric__number {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-weight: var(--fw-semibold);
  letter-spacing: -0.02em;
  color: var(--color-text);
  line-height: 1.1;
  overflow-wrap: anywhere;
}
.kit-metric__unit {
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.kit-metric__hint {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.kit-metric--sm .kit-metric__number {
  font-size: var(--fs-md);
}
.kit-metric--md .kit-metric__number {
  font-size: var(--fs-xl);
}
.kit-metric--lg .kit-metric__number {
  font-size: var(--fs-stat);
}
.kit-metric--xl .kit-metric__number {
  font-size: var(--fs-4xl);
  letter-spacing: -0.04em;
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
</style>
