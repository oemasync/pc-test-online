<template>
  <label class="kit-switch">
    <button
      type="button"
      class="kit-switch__track"
      role="switch"
      :aria-checked="modelValue ? 'true' : 'false'"
      :aria-label="label"
      @click="toggle"
      @keydown.space.prevent="toggle"
      @keydown.enter.prevent="toggle"
    >
      <span class="kit-switch__knob" />
    </button>
    <span class="kit-switch__text">
      <span class="kit-switch__label">{{ label }}</span>
      <span
        v-if="description"
        class="kit-switch__description"
      >{{ description }}</span>
    </span>
  </label>
</template>

<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue: boolean
    label: string
    description?: string
  }>(),
  {
    description: undefined,
  },
)

const emit = defineEmits<{ (e: 'update:modelValue', v: boolean): void }>()

function toggle(): void {
  emit('update:modelValue', !props.modelValue)
}
</script>

<style scoped>
.kit-switch {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-3);
  cursor: pointer;
}
.kit-switch__track {
  position: relative;
  width: 40px;
  height: 24px;
  border: none;
  border-radius: var(--radius-pill);
  background: var(--color-surface-3);
  padding: 0;
  transition: background var(--dur-2) var(--ease-out);
  flex-shrink: 0;
}
.kit-switch__track[aria-checked='true'] {
  background: var(--color-accent);
}
.kit-switch__knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 20px;
  height: 20px;
  border-radius: var(--radius-pill);
  background: var(--color-surface-1);
  box-shadow: var(--shadow-1);
  transition: transform var(--dur-2) var(--ease-out), background var(--dur-2) var(--ease-out);
}
.kit-switch__track[aria-checked='true'] .kit-switch__knob {
  transform: translateX(16px);
  background: var(--color-on-accent);
}
.kit-switch__text {
  display: flex;
  flex-direction: column;
  gap: var(--sp-0-5);
}
.kit-switch__label {
  font-size: var(--fs-md);
  color: var(--color-text);
  font-weight: var(--fw-medium);
}
.kit-switch__description {
  font-size: var(--fs-sm);
  color: var(--color-text-3);
}
@media (prefers-reduced-motion: reduce) {
  .kit-switch__track,
  .kit-switch__knob {
    transition: none;
  }
}
</style>

