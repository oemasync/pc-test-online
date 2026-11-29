<template>
  <div class="kit-tabs">
    <div
      class="kit-tabs__list"
      role="tablist"
      :aria-label="label"
    >
      <button
        v-for="(tab, i) in tabs"
        :id="`kit-tab-${tab.value}`"
        :key="tab.value"
        type="button"
        class="kit-tabs__tab"
        :class="{ 'kit-tabs__tab--active': tab.value === modelValue }"
        role="tab"
        :aria-selected="tab.value === modelValue"
        :aria-controls="`kit-tabpanel-${tab.value}`"
        :tabindex="tab.value === modelValue ? 0 : -1"
        @click="select(tab.value)"
        @keydown="onKeydown($event, i)"
      >
        <component
          :is="tab.icon"
          v-if="tab.icon"
          :size="14"
          aria-hidden="true"
        />
        {{ tab.label }}
        <span
          v-if="tab.value === modelValue"
          class="kit-tabs__underline"
          aria-hidden="true"
        />
      </button>
    </div>
    <div
      :id="`kit-tabpanel-${modelValue}`"
      class="kit-tabs__panel"
      role="tabpanel"
      :aria-labelledby="`kit-tab-${modelValue}`"
    >
      <slot
        name="panel"
        :active="modelValue"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue'

interface Tab {
  value: string
  label: string
  icon?: Component
}

const props = defineProps<{
  modelValue: string
  tabs: Tab[]
  label: string
}>()

const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>()

function select(v: string): void {
  emit('update:modelValue', v)
}

function onKeydown(ev: KeyboardEvent, i: number): void {
  const tabs = props.tabs
  let next: number
  if (ev.key === 'ArrowRight') next = (i + 1) % tabs.length
  else if (ev.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length
  else if (ev.key === 'Home') next = 0
  else if (ev.key === 'End') next = tabs.length - 1
  else return
  const chosen = tabs[next]
  if (!chosen) return
  ev.preventDefault()
  emit('update:modelValue', chosen.value)
  const btns = (ev.currentTarget as HTMLElement).parentElement?.querySelectorAll('[role="tab"]')
  const btn = btns?.[next] as HTMLElement | undefined
  btn?.focus()
}
</script>

<style scoped>
.kit-tabs__list {
  display: flex;
  gap: var(--sp-1);
  padding: 3px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-2);
  width: fit-content;
  max-width: 100%;
  overflow-x: auto;
}
.kit-tabs__tab {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1-5);
  height: 28px;
  min-height: 0;
  padding: 0 var(--sp-3);
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-3);
  font: inherit;
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  white-space: nowrap;
  cursor: pointer;
}
.kit-tabs__tab:hover:not(:disabled) { color: var(--color-text); background: var(--color-surface-3); }
.kit-tabs__tab--active,
.kit-tabs__tab--active:hover:not(:disabled) {
  background: var(--color-surface-1);
  color: var(--color-text);
  border-color: var(--color-border-strong);
  box-shadow: var(--shadow-1);
}
.kit-tabs__underline { display: none; }
.kit-tabs__panel { padding-top: var(--sp-4); }
</style>

