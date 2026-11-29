<template>
  <div class="kit-empty">
    <div class="kit-empty__icon">
      <component
        :is="icon"
        :size="24"
        aria-hidden="true"
      />
    </div>
    <h3 class="kit-empty__title">
      {{ title }}
    </h3>
    <p
      v-if="body"
      class="kit-empty__body"
    >
      {{ body }}
    </p>
    <div
      v-if="$slots.actions"
      class="kit-empty__actions"
    >
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue'

withDefaults(
  defineProps<{
    icon: Component
    title: string
    body?: string
  }>(),
  {
    body: undefined,
  },
)
</script>

<style scoped>
.kit-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--sp-3);
  padding: var(--sp-8) var(--sp-4);
}
.kit-empty__icon {
  width: 56px;
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-lg);
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
}
.kit-empty__title {
  font-family: var(--font-display);
  font-size: var(--fs-xl);
  font-weight: var(--fw-semibold);
  margin: 0;
}
.kit-empty__body {
  font-size: var(--fs-sm);
  color: var(--color-text-3);
  max-width: 320px;
  margin: 0;
}
.kit-empty__actions {
  display: flex;
  gap: var(--sp-2);
  margin-top: var(--sp-2);
}
</style>

