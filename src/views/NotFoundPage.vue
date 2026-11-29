<template>
  <div class="notfound">
    <h1
      class="visually-hidden"
      tabindex="-1"
    >
      {{ t('notFound.title') }}
    </h1>
    <KitEmptyState
      :icon="SearchX"
      :title="t('notFound.title')"
      :body="t('notFound.body')"
    >
      <template #actions>
        <KitButton
          variant="primary"
          size="md"
          to="/"
        >
          {{ t('home.goHome') }}
        </KitButton>
      </template>
    </KitEmptyState>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import KitEmptyState from '@/ui/kit/KitEmptyState.vue'
import KitButton from '@/ui/kit/KitButton.vue'
import { SearchX } from 'lucide-vue-next'

const { t } = useI18n()
</script>

<style scoped>
.notfound {
  display: grid;
  place-items: center;
  min-height: 60vh;
  padding: var(--sp-6) var(--sp-4);
}
</style>
