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
  display: flex;
  gap: var(--sp-3);
  padding: var(--sp-4);
  border-radius: var(--radius-md);
  background: var(--color-info-soft);
  position: relative;
  overflow: hidden;
}
.kit-callout__bar {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
}
.kit-callout__icon {
  flex-shrink: 0;
  margin-top: 2px;
}
.kit-callout__content {
  flex: 1;
  min-width: 0;
}
.kit-callout__title {
  margin: 0 0 var(--sp-1) 0;
  font-weight: var(--fw-semibold);
  font-size: var(--fs-md);
}
.kit-callout__body {
  font-size: var(--fs-sm);
  color: var(--color-text-2);
}
.kit-callout__actions {
  margin-top: var(--sp-3);
  display: flex;
  gap: var(--sp-2);
}

.kit-callout--info {
  background: var(--color-info-soft);
}
.kit-callout--info .kit-callout__bar,
.kit-callout--info .kit-callout__icon {
  color: var(--color-info);
}
.kit-callout--success {
  background: var(--color-success-soft);
}
.kit-callout--success .kit-callout__bar,
.kit-callout--success .kit-callout__icon {
  color: var(--color-success);
}
.kit-callout--warning {
  background: var(--color-warning-soft);
}
.kit-callout--warning .kit-callout__bar,
.kit-callout--warning .kit-callout__icon {
  color: var(--color-warning);
}
.kit-callout--danger {
  background: var(--color-danger-soft);
}
.kit-callout--danger .kit-callout__bar,
.kit-callout--danger .kit-callout__icon {
  color: var(--color-danger);
}
.kit-callout--neutral {
  background: var(--color-surface-2);
}
.kit-callout--neutral .kit-callout__bar,
.kit-callout--neutral .kit-callout__icon {
  color: var(--color-text-3);
}
.kit-callout__bar {
  background: currentColor;
}
</style>

