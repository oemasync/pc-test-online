<template>
  <div
    ref="board"
    class="kb"
    role="img"
    :aria-label="label"
    :style="boardStyle"
    @pointerdown.self="focusBoard"
  >
    <div
      v-for="k in layout.keys"
      :key="k.code"
      class="kb__key"
      :class="stateClass(k)"
      :style="keyStyle(k)"
      :data-testid="`key-${k.code}`"
      :data-code="k.code"
    >
      <span
        v-if="stateClass(k).includes('is-tested')"
        class="kb__check"
        aria-hidden="true"
      >✓</span>
      <span class="kb__legend">{{ legend(k) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { KeyboardLayout, LayoutKey } from './layout'

const props = defineProps<{
  layout: KeyboardLayout
  pressed: ReadonlySet<string>
  tested: ReadonlySet<string>
  label: string
}>()

const board = ref<HTMLElement | null>(null)

/** 1u in px: the board scales to the container, clamped to sane bounds. */
const boardStyle = computed(() => ({
  aspectRatio: `${props.layout.units} / 6.5`,
}))

function keyStyle(k: LayoutKey): Record<string, string> {
  return {
    left: `${(k.x / props.layout.units) * 100}%`,
    top: `${(k.y / 6.5) * 100}%`,
    width: `calc(${(k.w / props.layout.units) * 100}% - var(--kb-gap))`,
    height: `calc(${(k.h / 6.5) * 100}% - var(--kb-gap))`,
  }
}

function stateClass(k: LayoutKey): string {
  const parts = ['kb__key']
  if (k.os) parts.push('is-os')
  if (props.pressed.has(k.code)) parts.push('is-pressed')
  else if (props.tested.has(k.code)) parts.push('is-tested')
  return parts.join(' ')
}

function legend(k: LayoutKey): string {
  return k.display ?? k.label
}

function focusBoard(): void {
  board.value?.focus()
}

defineExpose({ board })
</script>

<style scoped>
.kb {
  --kb-gap: var(--sp-1);
  position: relative;
  width: 100%;
  max-width: 100%;
  outline: none;
  border-radius: var(--radius-md);
}
.kb:focus-visible {
  box-shadow: var(--focus-ring);
}
.kb__key {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 var(--sp-1);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  background: var(--color-surface-1);
  color: var(--color-text-2);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  line-height: 1.1;
  text-align: center;
  overflow: hidden;
  transition:
    background var(--dur-1) var(--ease-out),
    color var(--dur-1) var(--ease-out),
    border-color var(--dur-1) var(--ease-out),
    transform var(--dur-1) var(--ease-out),
    box-shadow var(--dur-1) var(--ease-out);
}
.kb__legend {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}
.kb__check {
  position: absolute;
  top: 1px;
  right: 2px;
  font-size: var(--fs-2xs);
  color: var(--color-accent-text);
  line-height: 1;
}
/* OS-reserved: dashed outline, never counted until observed. */
.kb__key.is-os {
  border-style: dashed;
  border-color: var(--color-border);
  /* text-3, not text-4: the legend still has to clear 4.5:1 on surface-1. */
  color: var(--color-text-3);
}
/* Tested: accent-soft fill, accent line, check mark. */
.kb__key.is-tested {
  background: var(--color-accent-soft);
  border-color: var(--color-accent-line);
  color: var(--color-accent-text);
}
/* Held: solid accent fill, on-accent text, pressed down. */
.kb__key.is-pressed {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: var(--color-on-accent);
  box-shadow: 0 0 0 4px var(--color-accent-soft);
  transform: translateY(1px);
}
.kb__key.is-pressed .kb__check {
  color: var(--color-on-accent);
}
@media (prefers-reduced-motion: reduce) {
  .kb__key {
    transition: none;
  }
  .kb__key.is-pressed {
    transform: none;
  }
}
</style>