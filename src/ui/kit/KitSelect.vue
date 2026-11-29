<template>
  <div class="kit-select">
    <label
      v-if="label"
      class="kit-select__label"
      :for="selectId"
    >{{ label }}</label>
    <div class="kit-select__wrap">
      <select
        :id="selectId"
        class="kit-select__field"
        :value="modelValue"
        :disabled="disabled"
        @change="onChange"
      >
        <option
          v-for="opt in options"
          :key="opt.value"
          :value="opt.value"
        >
          {{ opt.label }}
        </option>
      </select>
      <ChevronDown
        class="kit-select__chevron"
        :size="16"
        aria-hidden="true"
      />
    </div>
    <span
      v-if="hint"
      class="kit-select__hint"
    >{{ hint }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { ChevronDown } from 'lucide-vue-next'

interface Option {
  value: string | number
  label: string
}

const props = withDefaults(
  defineProps<{
    modelValue: string | number
    options: Option[]
    label?: string
    hint?: string
    disabled?: boolean
    id?: string
  }>(),
  {
    disabled: false,
    label: undefined,
    hint: undefined,
    id: undefined,
  },
)

const emit = defineEmits<{ (e: 'update:modelValue', v: string | number): void }>()

const generatedId = useId()
const selectId = computed(() => props.id || `kit-select-${generatedId}`)

function onChange(e: Event): void {
  const target = e.target as HTMLSelectElement
  emit('update:modelValue', target.value)
}
</script>

<style scoped>
.kit-select {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1-5);
}
.kit-select__label {
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  color: var(--color-text);
}
.kit-select__wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
}
.kit-select__field {
  appearance: none;
  width: 100%;
  padding-right: var(--sp-8);
  cursor: pointer;
}
.kit-select__chevron {
  position: absolute;
  right: var(--sp-3);
  pointer-events: none;
  color: var(--color-text-3);
}
.kit-select__hint {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
</style>

