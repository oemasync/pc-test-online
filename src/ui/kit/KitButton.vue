<template>
  <component
    :is="to ? RouterLink : 'button'"
    :to="to"
    class="kit-button"
    :class="[
      `kit-button--${variant}`,
      `kit-button--${size}`,
      { 'kit-button--block': block, 'kit-button--icon-only': iconOnly, 'kit-button--loading': loading },
    ]"
    :type="to ? undefined : type"
    :disabled="to ? (disabled || loading) : (disabled || loading)"
    :aria-busy="loading ? 'true' : undefined"
    :aria-label="ariaLabel"
    @click="onClick"
  >
    <span
      v-if="loading"
      class="kit-button__spinner"
      aria-hidden="true"
    >
      <Loader2 :size="iconSize" />
    </span>
    <span
      v-else-if="$slots.leading"
      class="kit-button__leading"
    >
      <slot name="leading" />
    </span>
    <span class="kit-button__label">
      <slot />
    </span>
    <span
      v-if="$slots.trailing"
      class="kit-button__trailing"
    >
      <slot name="trailing" />
    </span>
  </component>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { Loader2 } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
    size?: 'sm' | 'md' | 'lg'
    block?: boolean
    loading?: boolean
    disabled?: boolean
    type?: 'button' | 'submit' | 'reset'
    iconOnly?: boolean
    to?: string | Record<string, unknown>
    ariaLabel?: string
  }>(),
  {
    variant: 'secondary',
    size: 'md',
    block: false,
    loading: false,
    disabled: false,
    type: 'button',
    iconOnly: false,
    to: undefined,
    ariaLabel: undefined,
  },
)

const emit = defineEmits<{ (e: 'click', ev: MouseEvent): void }>()

const iconSize = computed(() => (props.size === 'sm' ? 14 : props.size === 'lg' ? 20 : 16))

onMounted(() => {
  if (props.iconOnly && !props.ariaLabel) {
    console.warn('KitButton: iconOnly requires an aria-label')
  }
})

function onClick(ev: MouseEvent): void {
  if (props.disabled || props.loading) {
    ev.preventDefault()
    ev.stopPropagation()
    return
  }
  emit('click', ev)
}

defineExpose({ onClick })
</script>

<style scoped>
.kit-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--sp-2);
  font: inherit;
  font-weight: var(--fw-medium);
  line-height: 1;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  cursor: pointer;
  text-decoration: none;
  transition: background var(--dur-1) var(--ease-out),
    border-color var(--dur-1) var(--ease-out),
    color var(--dur-1) var(--ease-out),
    box-shadow var(--dur-1) var(--ease-out),
    transform var(--dur-1) var(--ease-out);
  white-space: nowrap;
}
.kit-button--sm {
  height: 32px;
  padding: 0 var(--sp-3);
  font-size: var(--fs-sm);
}
.kit-button--md {
  height: 40px;
  padding: 0 var(--sp-4);
  font-size: var(--fs-md);
}
.kit-button--lg {
  height: 48px;
  padding: 0 var(--sp-5);
  font-size: var(--fs-lg);
}
.kit-button--block {
  width: 100%;
}
.kit-button--icon-only {
  width: 32px;
  padding: 0;
}
.kit-button--sm.kit-button--icon-only {
  width: 32px;
}
.kit-button--md.kit-button--icon-only {
  width: 40px;
}
.kit-button--lg.kit-button--icon-only {
  width: 48px;
}

.kit-button--primary {
  background: var(--color-accent);
  color: var(--color-on-accent);
  box-shadow: var(--glow-accent);
}
.kit-button--primary:hover:not(:disabled) {
  background: var(--color-accent-hover);
}
.kit-button--primary:active:not(:disabled) {
  transform: translateY(1px);
}

.kit-button--secondary {
  background: var(--color-surface-2);
  color: var(--color-text);
  border-color: var(--color-border-strong);
}
.kit-button--secondary:hover:not(:disabled) {
  border-color: var(--color-accent-text);
  background: var(--color-surface-3);
}
.kit-button--secondary:active:not(:disabled) {
  transform: translateY(1px);
}

.kit-button--ghost {
  background: transparent;
  color: var(--color-text-2);
}
.kit-button--ghost:hover:not(:disabled) {
  background: var(--color-surface-2);
  color: var(--color-text);
}
.kit-button--ghost:active:not(:disabled) {
  transform: translateY(1px);
}

.kit-button--danger {
  background: var(--color-danger-soft);
  color: var(--color-danger);
}
.kit-button--danger:hover:not(:disabled) {
  background: var(--color-danger);
  color: var(--color-on-danger);
}
.kit-button--danger:active:not(:disabled) {
  transform: translateY(1px);
}

.kit-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.kit-button__spinner {
  display: inline-flex;
  animation: kit-spin 0.8s linear infinite;
}
@media (prefers-reduced-motion: reduce) {
  .kit-button__spinner {
    animation: none;
  }
  .kit-button--primary:active:not(:disabled),
  .kit-button--secondary:active:not(:disabled),
  .kit-button--ghost:active:not(:disabled),
  .kit-button--danger:active:not(:disabled) {
    transform: none;
  }
}
@keyframes kit-spin {
  to {
    transform: rotate(360deg);
  }
}
.kit-button__label:empty {
  display: none;
}
</style>

