<template>
  <span
    class="kit-badge"
    :class="[
      `kit-badge--${tone}`,
      `kit-badge--${size}`,
      { 'kit-badge--uppercase': uppercase, 'kit-badge--dot': dot },
    ]"
  >
    <span v-if="dot" class="kit-badge__dot" aria-hidden="true" />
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
  /* CHIP: a badge whose text wraps (a long "Detected layout…" value in a
     390px card) must grow with its content. A fixed height clipped the second
     line and the text spilled out of the pill. */
  height: auto;
  min-height: 22px;
  padding: 2px var(--sp-2);
  border-radius: var(--radius-xs);
  border: 1px solid var(--color-border);
  background: transparent;
  color: var(--color-text-2);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-semibold);
  line-height: 1;
  white-space: normal;
  overflow-wrap: anywhere;
}
.kit-badge--sm {
  min-height: 20px;
  padding: 2px var(--sp-1-5);
}
.kit-badge--md {
  min-height: 22px;
}
.kit-badge--uppercase {
  text-transform: uppercase;
  letter-spacing: var(--ls-wide);
  font-size: 0.65rem;
}
.kit-badge--accent {
  color: var(--color-accent-text);
  background: var(--color-accent-soft);
  border-color: var(--color-accent-line);
}
.kit-badge--success {
  color: var(--color-success);
  background: var(--color-success-soft);
  border-color: var(--color-success-line);
}
.kit-badge--warning {
  color: var(--color-warning);
  background: var(--color-warning-soft);
  border-color: var(--color-warning-line);
}
.kit-badge--danger {
  color: var(--color-danger);
  background: var(--color-danger-soft);
  border-color: var(--color-danger-line);
}
.kit-badge--info {
  color: var(--color-info);
  background: var(--color-info-soft);
  border-color: var(--color-info-line);
}
.kit-badge__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 0 3px color-mix(in srgb, currentColor 18%, transparent);
}
</style>
