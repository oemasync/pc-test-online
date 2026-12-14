<template>
  <span class="kit-switch">
    <!-- GitRoll: "aria-checked required by switch" — false positive: Vue binds :aria-checked below; Sonar does not evaluate Vue bindings. -->
    <button
      type="button"
      class="kit-switch__track"
      role="switch"
      :aria-checked="modelValue"
      :aria-label="label"
      @click="toggle"
      @keydown.space.prevent="toggle"
      @keydown.enter.prevent="toggle"
    >
      <span class="kit-switch__knob" />
    </button>
    <span class="kit-switch__text">
      <span class="kit-switch__label">{{ label }}</span>
      <span v-if="description" class="kit-switch__description">{{ description }}</span>
    </span>
  </span>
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

const emit = defineEmits<{ 'update:modelValue': [v: boolean] }>()

function toggle(): void {
  emit('update:modelValue', !props.modelValue)
}
</script>

<style scoped>
.kit-switch {
  display: inline-flex;
  align-items: flex-start;
  gap: var(--sp-3);
  cursor: pointer;
}
.kit-switch__track {
  position: relative;
  flex-shrink: 0;
  width: 36px;
  height: 24px;
  min-height: 0;
  margin-top: 0;
  padding: 0;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
  background: var(--color-surface-4);
  cursor: pointer;
  transition:
    background var(--dur-2) var(--ease-out),
    border-color var(--dur-2) var(--ease-out);
}
.kit-switch__track:hover:not(:disabled) {
  background: var(--color-surface-4);
  border-color: var(--color-text-4);
}
.kit-switch__track[aria-checked='true'],
.kit-switch__track[aria-checked='true']:hover:not(:disabled) {
  background: var(--color-accent);
  border-color: var(--color-accent);
}
.kit-switch__knob {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--color-text-2);
  box-shadow: var(--shadow-1);
  transition:
    transform var(--dur-2) var(--ease-spring),
    background var(--dur-2) var(--ease-out);
}
.kit-switch__track[aria-checked='true'] .kit-switch__knob {
  transform: translateX(14px);
  background: var(--color-on-accent);
}
.kit-switch__text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.kit-switch__label {
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  color: var(--color-text);
}
.kit-switch__description {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
</style>
