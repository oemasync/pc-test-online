<template>
  <div
    class="kit-stat-grid"
    :style="{ '--kit-min': minWidth + 'px' }"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    minWidth?: number
  }>(),
  {
    minWidth: 160,
  },
)
</script>

<style scoped>
.kit-stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(var(--kit-min), 1fr));
  gap: var(--sp-3);
}
</style>

