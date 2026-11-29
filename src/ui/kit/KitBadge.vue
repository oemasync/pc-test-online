<template>
  <span
    class="kit-badge"
    :class="[
      `kit-badge--${tone}`,
      `kit-badge--${size}`,
      { 'kit-badge--uppercase': uppercase, 'kit-badge--dot': dot },
    ]"
  >
    <span
      v-if="dot"
      class="kit-badge__dot"
      aria-hidden="true"
    />
    <slot />
  </span>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info'
    size?: 'sm' | 'md'
    dot?: boolean
    uppercase?: boolean
  }>(),
  {
    tone: 'neutral',
    size: 'md',
    dot: false,
    uppercase: false,
  },
)
</script>

<style scoped>
.kit-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1-5);
  border-radius: var(--radius-pill);
  font-weight: var(--fw-medium);
  line-height: 1;
  white-space: nowrap;
}
.kit-badge--sm {
  font-size: var(--fs-xs);
  padding: var(--sp-0-5) var(--sp-2);
}
.kit-badge--md {
  font-size: var(--fs-sm);
  padding: var(--sp-1) var(--sp-3);
}
.kit-badge--uppercase {
  font-size: var(--fs-xs);
  letter-spacing: var(--ls-wide);
  text-transform: uppercase;
}
.kit-badge__dot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-pill);
  background: currentColor;
}

.kit-badge--neutral {
  background: var(--color-surface-3);
  color: var(--color-text-2);
}
.kit-badge--accent {
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
}
.kit-badge--success {
  background: var(--color-success-soft);
  color: var(--color-success);
}
.kit-badge--warning {
  background: var(--color-warning-soft);
  color: var(--color-warning);
}
.kit-badge--danger {
  background: var(--color-danger-soft);
  color: var(--color-danger);
}
.kit-badge--info {
  background: var(--color-info-soft);
  color: var(--color-info);
}
</style>

