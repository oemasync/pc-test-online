<template>
  <KitCallout
    v-if="kind"
    tone="warning"
    :title="t('mediaErrors.' + kind)"
    :icon="Lock"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { MediaErrorKind } from '@/lib/media'
import KitCallout from '@/ui/kit/KitCallout.vue'
import { Lock } from 'lucide-vue-next'

defineProps<{ kind: MediaErrorKind | null }>()
const { t } = useI18n()
</script>

<style scoped>
.permission-prompt {
  /* compatibility shim: keep class name for legacy selectors */
}
</style>
EOF