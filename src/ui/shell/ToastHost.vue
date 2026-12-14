<template>
  <output class="toast-host" aria-live="polite">
    <TransitionGroup name="toast" tag="div" class="toast-host__list">
      <div
        v-for="item in toasts"
        :key="item.id"
        class="toast-host__item"
        :class="`toast-host__item--${item.tone ?? 'info'}`"
      >
        <span>{{ item.message }}</span>
        <button
          type="button"
          class="toast-host__close"
          :aria-label="t('buttons.cancel')"
          @click="removeToast(item.id)"
        >
          ×
        </button>
      </div>
    </TransitionGroup>
  </output>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useToasts, removeToast } from '@/ui/toast'

const { t } = useI18n()
const toasts = useToasts()
</script>

<style scoped>
.toast-host {
  /* native <output> (implicit role=status): reset UA inline display */
  display: block;
  position: fixed;
  left: 50%;
  bottom: 5.5rem;
  transform: translateX(-50%);
  z-index: var(--z-toast);
  pointer-events: none;
  width: min(90vw, 420px);
}
.toast-host__list {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
}
.toast-host__item {
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-3) var(--sp-4);
  background: var(--color-surface-1);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-2);
  color: var(--color-text);
  font-size: var(--fs-sm);
  animation: toastIn var(--dur-2) var(--ease-out);
}
@keyframes toastIn {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@media (prefers-reduced-motion: reduce) {
  .toast-host__item {
    animation: none;
  }
}
.toast-host__close {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-3);
  cursor: pointer;
  font-size: var(--fs-lg);
  line-height: 1;
}
.toast-host__close:hover {
  color: var(--color-text);
  background: var(--color-surface-3);
}
</style>
