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
  min-width: 24px;
  padding: var(--sp-0-5) var(--sp-1-5);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  color: var(--color-text);
  background: var(--color-surface-2);
  border: 1px solid var(--color-border-strong);
  border-bottom-width: 2px;
  border-radius: var(--radius-xs);
  line-height: 1;
}
</style>

