<template>
  <div
    class="kit-callout"
    :class="`kit-callout--${tone}`"
    :role="assertive ? 'alert' : 'status'"
  >
    <span
      class="kit-callout__bar"
      aria-hidden="true"
    />
    <component
      :is="resolvedIcon"
      class="kit-callout__icon"
      :size="20"
      aria-hidden="true"
    />
    <div class="kit-callout__content">
      <p
        v-if="title"
        class="kit-callout__title"
      >
        {{ title }}
      </p>
      <div class="kit-callout__body">
        <slot />
      </div>
      <div
        v-if="$slots.actions"
        class="kit-callout__actions"
      >
        <slot name="actions" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Info, CheckCircle2, AlertTriangle, OctagonAlert } from 'lucide-vue-next'
import type { Component } from 'vue'

const props = withDefaults(
  defineProps<{
    tone?: 'info' | 'success' | 'warning' | 'danger' | 'neutral'
    title?: string
    icon?: Component
    assertive?: boolean
  }>(),
  {
    tone: 'info',
    title: undefined,
    icon: undefined,
    assertive: false,
  },
)

const iconMap = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: OctagonAlert,
  neutral: Info,
}
const resolvedIcon = computed(() => props.icon ?? iconMap[props.tone])
</script>

<style scoped>
.kit-callout {
  position: relative;
  display: flex;
  gap: var(--sp-3);
  padding: var(--sp-3) var(--sp-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-2);
  color: var(--color-text-2);
  font-size: var(--fs-sm);
}
.kit-callout__bar { display: none; }
.kit-callout__icon { display: inline-flex; flex-shrink: 0; padding-top: 1px; color: var(--color-text-3); }
.kit-callout__content { display: flex; flex-direction: column; gap: var(--sp-1); min-width: 0; flex: 1; }
.kit-callout__title { font-weight: var(--fw-semibold); color: var(--color-text); }
.kit-callout__body { line-height: var(--lh-normal); }
.kit-callout__actions { display: flex; flex-wrap: wrap; gap: var(--sp-2); margin-top: var(--sp-2); }
.kit-callout--info { background: var(--color-info-soft); border-color: var(--color-info-line); }
.kit-callout--info .kit-callout__icon { color: var(--color-info); }
.kit-callout--success { background: var(--color-success-soft); border-color: var(--color-success-line); }
.kit-callout--success .kit-callout__icon { color: var(--color-success); }
.kit-callout--warning { background: var(--color-warning-soft); border-color: var(--color-warning-line); }
.kit-callout--warning .kit-callout__icon { color: var(--color-warning); }
.kit-callout--danger { background: var(--color-danger-soft); border-color: var(--color-danger-line); }
.kit-callout--danger .kit-callout__icon { color: var(--color-danger); }
</style>

