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
.kit-select { display: flex; flex-direction: column; gap: var(--sp-1-5); min-width: 0; }
.kit-select__label { font-size: var(--fs-xs); font-weight: var(--fw-medium); color: var(--color-text-3); }
.kit-select__wrap { position: relative; display: flex; align-items: center; }
.kit-select__field {
  appearance: none;
  width: 100%;
  height: var(--control-h-md);
  min-height: 0;
  padding: 0 var(--sp-8) 0 var(--sp-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  background: var(--color-surface-1);
  color: var(--color-text);
  font-size: var(--fs-sm);
  text-overflow: ellipsis;
  cursor: pointer;
  box-shadow: var(--shadow-1);
}
.kit-select__field:hover:not(:disabled) { background: var(--color-surface-3); }
.kit-select__chevron { position: absolute; right: var(--sp-2-5); pointer-events: none; color: var(--color-text-3); }
.kit-select__hint { font-size: var(--fs-xs); color: var(--color-text-3); }
</style>

