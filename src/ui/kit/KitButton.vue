<template>
  <component
    :is="to ? RouterLink : 'button'"
    :to="to"
    class="kit-button"
    :class="[
      `kit-button--${variant}`,
      `kit-button--${size}`,
      {
        'kit-button--block': block,
        'kit-button--icon-only': iconOnly,
        'kit-button--loading': loading,
      },
    ]"
    :type="to ? undefined : type"
    :disabled="disabled || loading"
    :aria-busy="loading ? 'true' : undefined"
    :aria-label="ariaLabel"
    @click="onClick"
  >
    <span v-if="loading" class="kit-button__spinner" aria-hidden="true">
      <Loader2 :size="iconSize" />
    </span>
    <span v-else-if="$slots.leading" class="kit-button__leading">
      <slot name="leading" />
    </span>
    <span class="kit-button__label">
      <slot />
    </span>
    <span v-if="$slots.trailing" class="kit-button__trailing">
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
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--sp-2);
  font: inherit;
  font-weight: var(--fw-medium);
  letter-spacing: -0.005em;
  line-height: 1;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  cursor: pointer;
  text-decoration: none;
  white-space: nowrap;
  user-select: none;
  min-height: 0;
  transition:
    background var(--dur-1) var(--ease-out),
    border-color var(--dur-1) var(--ease-out),
    color var(--dur-1) var(--ease-out),
    box-shadow var(--dur-2) var(--ease-out),
    transform var(--dur-1) var(--ease-out);
}
.kit-button:hover {
  text-decoration: none;
}
.kit-button--sm {
  height: var(--control-h-sm);
  padding: 0 var(--sp-2-5);
  font-size: var(--fs-xs);
  gap: var(--sp-1-5);
}
.kit-button--md {
  height: var(--control-h-md);
  padding: 0 var(--sp-3);
  font-size: var(--fs-sm);
}
.kit-button--lg {
  height: var(--control-h-lg);
  padding: 0 var(--sp-5);
  font-size: var(--fs-md);
  font-weight: var(--fw-semibold);
}
.kit-button--block {
  width: 100%;
}
.kit-button--icon-only {
  padding: 0;
}
.kit-button--sm.kit-button--icon-only {
  width: var(--control-h-sm);
}
.kit-button--md.kit-button--icon-only {
  width: var(--control-h-md);
}
.kit-button--lg.kit-button--icon-only {
  width: var(--control-h-lg);
}
/* W5 visual #8: a 14px icon in a 28px box left icon-only sm buttons 16px wide
   (border-box), under the 24px WCAG 2.5.8 target floor. */
.kit-button--icon-only {
  min-inline-size: 24px;
  min-block-size: 24px;
}

.kit-button--primary {
  background: var(--color-accent);
  color: var(--color-on-accent);
  border-color: var(--color-accent);
  box-shadow:
    var(--shadow-1),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
}
.kit-button--primary:hover:not(:disabled) {
  background: var(--color-accent-hover);
  border-color: var(--color-accent-hover);
  box-shadow: var(--glow-accent);
}
.kit-button--secondary {
  background: var(--color-surface-1);
  color: var(--color-text);
  border-color: var(--color-border-strong);
  box-shadow: var(--shadow-1);
}
.kit-button--secondary:hover:not(:disabled) {
  background: var(--color-surface-3);
}
.kit-button--ghost {
  background: transparent;
  color: var(--color-text-2);
}
.kit-button--ghost:hover:not(:disabled) {
  background: var(--color-surface-3);
  color: var(--color-text);
}
.kit-button--danger {
  background: var(--color-danger-soft);
  color: var(--color-danger);
  border-color: var(--color-danger-line);
}
.kit-button--danger:hover:not(:disabled) {
  background: var(--color-danger);
  border-color: var(--color-danger);
  color: var(--color-on-danger);
}
/* U5: disabled Pass uses the standard disabled treatment from base.css
   (neutral surface + the shared opacity rule), never a faded success fill. */
.kit-button--primary:disabled,
.kit-button--primary:disabled:hover {
  background: var(--color-surface-1);
  color: var(--color-text-2);
  border-color: var(--color-border-strong);
  opacity: 0.5;
  box-shadow: none;
  cursor: not-allowed;
  transform: none;
}
.kit-button:active:not(:disabled) {
  transform: translateY(1px);
}
.kit-button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  box-shadow: none;
}
.kit-button svg {
  display: block;
}
.kit-button__leading,
.kit-button__trailing,
.kit-button__spinner {
  display: inline-flex;
  flex-shrink: 0;
}
.kit-button__spinner {
  animation: kit-spin 0.8s linear infinite;
}
.kit-button__label:empty {
  display: none;
}
@keyframes kit-spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .kit-button__spinner {
    animation: none;
  }
  .kit-button:active:not(:disabled) {
    transform: none;
  }
}
</style>
