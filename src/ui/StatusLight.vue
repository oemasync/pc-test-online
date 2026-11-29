<template>
  <span
    class="status-light"
    :class="`status-light--${status}`"
    :aria-label="t(`status.${status}`)"
    role="img"
  >
    <Check
      v-if="status === 'passed'"
      :size="10"
      class="status-light__icon"
    />
    <X
      v-else-if="status === 'failed'"
      :size="10"
      class="status-light__icon"
    />
    <SkipForward
      v-else-if="status === 'skipped'"
      :size="10"
      class="status-light__icon"
    />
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
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 10px;
  height: 10px;
  border-radius: var(--radius-full);
  background: var(--color-text-3);
  flex-shrink: 0;
}
.status-light--pending { background: var(--color-text-3); }
.status-light--running {
  background: var(--color-info);
  animation: pulse var(--dur-3) var(--ease-in-out) infinite;
}
.status-light--passed { background: var(--color-success); color: var(--color-on-success); }
.status-light--failed { background: var(--color-danger); color: var(--color-on-danger); }
.status-light--skipped { background: var(--color-warning); color: var(--color-on-warning); }
.status-light__icon { display: block; }
@media (prefers-reduced-motion: reduce) {
  .status-light--running { animation: none; }
}
@keyframes pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(0.85); }
}
</style>
EOF