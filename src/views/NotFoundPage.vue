<template>
  <KitEmptyState
    :icon="SearchX"
    :title="t('notFound.title')"
    :body="t('notFound.message')"
  >
    <template #actions>
      <KitButton
        variant="primary"
        to="/"
      >
        {{ t('home.goHome') }}
      </KitButton>
    </template>
  </KitEmptyState>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import KitEmptyState from '@/ui/kit/KitEmptyState.vue'
import KitButton from '@/ui/kit/KitButton.vue'
import { SearchX } from 'lucide-vue-next'

const { t } = useI18n()
</script>
EOF