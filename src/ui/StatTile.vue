<template>
  <div
    class="stat-tile"
    :aria-live="live"
    :aria-atomic="live === 'polite' ? 'true' : undefined"
  >
    <span class="stat-tile__label">{{ label }}</span>
    <span class="stat-tile__value">{{ value }}</span>
  </div>
</template>

<script setup lang="ts">
/**
 * A single readout. `live` defaults to 'off': a tile that updates on every
 * frame or keystroke must not be a live region, or a screen reader re-reads it
 * continuously. Pass `live="polite"` only for a value that changes once per
 * user action, and prefer the shared announcer (src/ui/shell/announcer.ts) for
 * anything that also needs rate limiting.
 */
withDefaults(
  defineProps<{ label: string; value: string | number; live?: 'off' | 'polite' }>(),
  { live: 'off' },
)
</script>

<style scoped>
.stat-tile {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-3);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}
.stat-tile__label {
  font-size: var(--text-xs);
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.stat-tile__value {
  font-size: var(--text-lg);
  font-weight: 600;
  line-height: var(--leading-tight);
}
</style>