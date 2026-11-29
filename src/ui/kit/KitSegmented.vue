<template>
  <div
    class="kit-segmented"
    :class="[
      `kit-segmented--${size}`,
      { 'kit-segmented--block': block },
    ]"
    role="radiogroup"
    :aria-label="label"
  >
    <span
      class="kit-segmented__pill"
      :style="{ transform: `translateX(${activeIndex * 100}%)`, width: pillWidth }"
      aria-hidden="true"
    />
    <button
      v-for="(opt, i) in options"
      :key="opt.value"
      type="button"
      class="kit-segmented__option"
      :class="{ 'kit-segmented__option--active': opt.value === modelValue }"
      role="radio"
      :aria-checked="opt.value === modelValue"
      :tabindex="opt.value === modelValue ? 0 : -1"
      :disabled="opt.disabled"
      @click="select(opt.value)"
      @keydown="onKeydown($event, i)"
    >
      <component
        :is="opt.icon"
        v-if="opt.icon"
        :size="14"
        aria-hidden="true"
      />
      {{ opt.label }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Component } from 'vue'

interface Option {
  value: string
  label: string
  icon?: Component
  disabled?: boolean
}

const props = withDefaults(
  defineProps<{
    modelValue: string
    options: Option[]
    label: string
    size?: 'sm' | 'md'
    block?: boolean
  }>(),
  {
    size: 'md',
    block: false,
  },
)

const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>()

const activeIndex = computed(() => {
  const i = props.options.findIndex((o) => o.value === props.modelValue)
  return i < 0 ? 0 : i
})

const pillWidth = computed(() => (props.options.length ? `${100 / props.options.length}%` : '0%'))

function select(v: string): void {
  const opt = props.options.find((o) => o.value === v)
  if (opt?.disabled) return
  emit('update:modelValue', v)
}

function onKeydown(ev: KeyboardEvent, i: number): void {
  const opts = props.options
  let next: number
  if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') next = Math.min(opts.length - 1, i + 1)
  else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') next = Math.max(0, i - 1)
  else if (ev.key === 'Home') next = 0
  else if (ev.key === 'End') next = opts.length - 1
  else return
  ev.preventDefault()
  // skip disabled
  while (next !== i && opts[next]?.disabled === true) {
    next += next > i ? 1 : -1
    if (next < 0 || next >= opts.length) return
  }
  const chosen = opts[next]
  if (!chosen) return
  select(chosen.value)
  // focus
  const btns = (ev.currentTarget as HTMLElement).parentElement?.querySelectorAll('button')
  btns?.[next]?.focus()
}
</script>

<style scoped>
.kit-segmented {
  position: relative;
  display: inline-flex;
  width: fit-content;
  max-width: 100%;
  padding: 3px;
  gap: 2px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-2);
  overflow-x: auto;
}
.kit-segmented--block { display: flex; width: 100%; }
.kit-segmented--block .kit-segmented__option { flex: 1 1 0; }
.kit-segmented--sm .kit-segmented__option { height: 24px; font-size: var(--fs-xs); padding: 0 var(--sp-2-5); }
.kit-segmented--md .kit-segmented__option { height: 28px; font-size: var(--fs-sm); padding: 0 var(--sp-3); }
.kit-segmented__pill { display: none; }
.kit-segmented__option {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  gap: var(--sp-1-5);
  min-height: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-3);
  font: inherit;
  font-weight: var(--fw-medium);
  white-space: nowrap;
  cursor: pointer;
  transition: background var(--dur-1) var(--ease-out), color var(--dur-1) var(--ease-out);
}
.kit-segmented__option:hover:not(:disabled) { color: var(--color-text); background: var(--color-surface-3); }
.kit-segmented__option--active,
.kit-segmented__option--active:hover:not(:disabled) {
  background: var(--color-surface-1);
  color: var(--color-text);
  border-color: var(--color-border-strong);
  box-shadow: var(--shadow-1);
}
.kit-segmented__option:disabled { opacity: 0.45; cursor: not-allowed; }
</style>

