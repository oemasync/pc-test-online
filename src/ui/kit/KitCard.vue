<template>
  <component
    :is="as"
    class="kit-card"
    :class="[
      `kit-card--tone-${tone}`,
      `kit-card--padding-${padding}`,
      { 'kit-card--interactive': interactive },
    ]"
  >
    <header v-if="$slots.header" class="kit-card__header">
      <slot name="header" />
    </header>
    <div class="kit-card__body">
      <slot />
    </div>
    <footer v-if="$slots.footer" class="kit-card__footer">
      <slot name="footer" />
    </footer>
  </component>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    as?: 'section' | 'div' | 'article'
    padding?: 'none' | 'sm' | 'md' | 'lg'
    tone?: 'default' | 'raised' | 'inset'
    interactive?: boolean
  }>(),
  {
    as: 'section',
    padding: 'md',
    tone: 'default',
    interactive: false,
  },
)
</script>

<style scoped>
.kit-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--color-surface-1);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-1);
  color: var(--color-text);
}
.kit-card--tone-raised {
  box-shadow: var(--shadow-2), var(--inner-highlight);
}
.kit-card--tone-inset {
  background: var(--color-surface-2);
  box-shadow: none;
}
.kit-card--interactive {
  cursor: pointer;
  transition:
    border-color var(--dur-2) var(--ease-out),
    background var(--dur-2) var(--ease-out),
    box-shadow var(--dur-2) var(--ease-out),
    transform var(--dur-2) var(--ease-out);
}
.kit-card--interactive:hover {
  border-color: var(--color-border-strong);
  background: color-mix(in srgb, var(--color-surface-1) 70%, var(--color-surface-3));
  box-shadow: var(--shadow-2);
  transform: translateY(-1px);
}
.kit-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-3) var(--sp-4);
  border-bottom: 1px solid var(--color-border);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
}
.kit-card__footer {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  padding: var(--sp-3) var(--sp-4);
  border-top: 1px solid var(--color-border);
  background: var(--color-surface-2);
  border-radius: 0 0 var(--radius-lg) var(--radius-lg);
}
.kit-card__body {
  flex: 1;
  min-width: 0;
}
.kit-card--padding-none .kit-card__body {
  padding: 0;
}
.kit-card--padding-sm .kit-card__body {
  padding: var(--sp-3);
}
.kit-card--padding-md .kit-card__body {
  padding: var(--sp-4);
}
.kit-card--padding-lg .kit-card__body {
  padding: var(--sp-6);
}
@media (prefers-reduced-motion: reduce) {
  .kit-card--interactive:hover {
    transform: none;
  }
}
</style>
