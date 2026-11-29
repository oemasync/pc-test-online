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
    <header
      v-if="$slots.header"
      class="kit-card__header"
    >
      <slot name="header" />
    </header>
    <div class="kit-card__body">
      <slot />
    </div>
    <footer
      v-if="$slots.footer"
      class="kit-card__footer"
    >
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
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  transition: transform var(--dur-2) var(--ease-out),
    box-shadow var(--dur-2) var(--ease-out),
    border-color var(--dur-2) var(--ease-out);
}
.kit-card--tone-default {
  background: var(--color-surface-1);
  box-shadow: var(--shadow-1);
}
.kit-card--tone-raised {
  background: var(--color-surface-1);
  box-shadow: var(--shadow-2);
}
.kit-card--tone-inset {
  background: var(--color-surface-2);
  box-shadow: none;
}
.kit-card--padding-none {
  padding: 0;
}
.kit-card--padding-sm {
  padding: var(--sp-3);
}
.kit-card--padding-md {
  padding: var(--sp-5);
}
.kit-card--padding-lg {
  padding: calc(var(--sp-6) + var(--sp-1));
}
.kit-card__header {
  padding-bottom: var(--sp-3);
  margin-bottom: var(--sp-3);
  border-bottom: 1px solid var(--color-border);
}
.kit-card__footer {
  margin-top: var(--sp-3);
  padding-top: var(--sp-3);
  border-top: 1px solid var(--color-border);
}
.kit-card--interactive:hover {
  border-color: var(--color-border-strong);
  box-shadow: var(--shadow-2);
  transform: translateY(-2px);
}
@media (prefers-reduced-motion: reduce) {
  .kit-card--interactive:hover {
    transform: none;
  }
}
</style>

