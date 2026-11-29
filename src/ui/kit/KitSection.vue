<template>
  <section class="kit-section">
    <header class="kit-section__header">
      <div class="kit-section__title-wrap">
        <p
          v-if="eyebrow"
          class="kit-section__eyebrow"
        >
          {{ eyebrow }}
        </p>
        <component
          :is="headingTag"
          class="kit-section__title"
        >
          {{ title }}
        </component>
        <p
          v-if="description"
          class="kit-section__description"
        >
          {{ description }}
        </p>
      </div>
      <div
        v-if="$slots.actions"
        class="kit-section__actions"
      >
        <slot name="actions" />
      </div>
    </header>
    <div class="kit-section__body">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    eyebrow?: string
    title: string
    description?: string
    level?: 2 | 3
  }>(),
  {
    level: 2,
    eyebrow: undefined,
    description: undefined,
  },
)

const headingTag = computed(() => (props.level === 3 ? 'h3' : 'h2'))
</script>

<style scoped>
.kit-section {
  display: flex;
  flex-direction: column;
  gap: var(--sp-5);
}
.kit-section__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--sp-4);
  flex-wrap: wrap;
}
.kit-section__title-wrap {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  min-width: 0;
}
.kit-section__eyebrow {
  font-size: var(--fs-xs);
  letter-spacing: var(--ls-wide);
  text-transform: uppercase;
  color: var(--color-accent-text);
  font-weight: var(--fw-medium);
  margin: 0;
}
.kit-section__title {
  font-family: var(--font-display);
  font-weight: var(--fw-semibold);
  letter-spacing: var(--ls-tight);
  line-height: var(--lh-tight);
  margin: 0;
}
.kit-section__title:where(h2) {
  font-size: var(--fs-3xl);
}
.kit-section__title:where(h3) {
  font-size: var(--fs-xl);
}
.kit-section__description {
  font-size: var(--fs-sm);
  color: var(--color-text-3);
  margin: 0;
  max-width: 60ch;
}
.kit-section__body {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}
</style>

