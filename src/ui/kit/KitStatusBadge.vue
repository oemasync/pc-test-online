<template>
  <KitBadge :tone="tone">
    <component
      :is="icon"
      :size="14"
      aria-hidden="true"
    />
    {{ t(`status.${status}`) }}
  </KitBadge>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Circle, Loader, CheckCircle2, XCircle, SkipForward } from 'lucide-vue-next'
import type { TestStatus } from '@/core/types'
import KitBadge from './KitBadge.vue'

const props = defineProps<{ status: TestStatus }>()

const { t } = useI18n()

const map = {
  pending: { tone: 'neutral' as const, icon: Circle },
  running: { tone: 'info' as const, icon: Loader },
  passed: { tone: 'success' as const, icon: CheckCircle2 },
  failed: { tone: 'danger' as const, icon: XCircle },
  skipped: { tone: 'warning' as const, icon: SkipForward },
}

const tone = computed(() => map[props.status].tone)
const icon = computed(() => map[props.status].icon)
</script>

