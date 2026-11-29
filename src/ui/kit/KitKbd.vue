<template>
  <kbd class="kit-kbd">
    <slot />
  </kbd>
</template>

<script setup lang="ts">
</script>

<style scoped>
.kit-kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 var(--sp-1-5);
  border: 1px solid var(--color-border-strong);
  border-bottom-width: 2px;
  border-radius: var(--radius-xs);
  background: var(--color-surface-2);
  color: var(--color-text-2);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  line-height: 1;
}
</style>

