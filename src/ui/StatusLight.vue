<template>
  <!-- GitRoll: "use <img> instead of img role" — false positive here:
       <img> is a void element and cannot contain the status glyph below,
       and role="img" + aria-label on a span is the correct ARIA pattern. -->
  <span
    class="status-light"
    :class="`status-light--${status}`"
    :aria-label="t(`status.${status}`)"
    role="img"
  >
    <Check v-if="status === 'passed'" :size="10" class="status-light__icon" />
    <X v-else-if="status === 'failed'" :size="10" class="status-light__icon" />
    <SkipForward v-else-if="status === 'skipped'" :size="10" class="status-light__icon" />
  </span>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { TestStatus } from '@/core/types'
import { Check, X, SkipForward } from 'lucide-vue-next'

defineProps<{ status: TestStatus }>()
const { t } = useI18n()
</script>

<style scoped>
.status-light {
  display: inline-grid;
  place-items: center;
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1.5px solid var(--color-border-strong);
  background: transparent;
  color: transparent;
}
.status-light__icon {
  stroke-width: 3;
}
.status-light--running {
  border-color: var(--color-info);
  background: var(--color-info-soft);
  box-shadow: 0 0 0 3px var(--color-info-soft);
  animation: status-pulse 1.6s var(--ease-in-out) infinite;
}
.status-light--passed {
  border-color: var(--color-success);
  background: var(--color-success);
  color: var(--color-on-success);
}
.status-light--failed {
  border-color: var(--color-danger);
  background: var(--color-danger);
  color: var(--color-on-danger);
}
.status-light--skipped {
  border-color: var(--color-warning);
  background: var(--color-warning-soft);
  color: var(--color-warning);
}
@keyframes status-pulse {
  0%,
  100% {
    box-shadow: 0 0 0 0 var(--color-info-soft);
  }
  50% {
    box-shadow: 0 0 0 5px var(--color-info-soft);
  }
}
@media (prefers-reduced-motion: reduce) {
  .status-light--running {
    animation: none;
  }
}
</style>
