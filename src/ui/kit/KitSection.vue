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
.kit-section { display: flex; flex-direction: column; gap: var(--sp-4); }
.kit-section__header { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--sp-4); flex-wrap: wrap; }
.kit-section__title-wrap { display: flex; flex-direction: column; gap: var(--sp-1); min-width: 0; }
.kit-section__eyebrow {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-medium);
  letter-spacing: var(--ls-wide);
  text-transform: uppercase;
  color: var(--color-accent-text);
}
.kit-section__title { font-size: var(--fs-xl); font-weight: var(--fw-semibold); letter-spacing: var(--ls-tight); }
.kit-section__description { font-size: var(--fs-sm); color: var(--color-text-3); max-width: 70ch; }
.kit-section__actions { display: flex; gap: var(--sp-2); align-items: center; }
.kit-section__body { min-width: 0; }
</style>

