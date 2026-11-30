<template>
  <div
    v-if="pads.length > 0"
    class="pp"
    role="radiogroup"
    :aria-label="t('tests.gamepad.padPicker')"
  >
    <button
      v-for="pad in pads"
      :key="pad.index"
      type="button"
      class="pp__option"
      :class="{ 'pp__option--active': pad.index === selectedIndex }"
      role="radio"
      :aria-checked="pad.index === selectedIndex"
      :tabindex="pad.index === selectedIndex ? 0 : -1"
      :aria-label="pad.id"
      :title="pad.id"
      @click="select(pad.index)"
      @keydown="onKeydown($event, pad.index)"
    >
      #{{ pad.index }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';

interface PadLike {
    index: number;
    id: string;
}

const props = defineProps<{
    pads: readonly PadLike[];
    selectedIndex: number | null;
}>();

const emit = defineEmits<{
    (e: 'update:selectedIndex', value: number): void;
}>();

const { t } = useI18n();

function select(index: number): void {
    emit('update:selectedIndex', index);
}

function onKeydown(event: KeyboardEvent, index: number): void {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const positions = props.pads.map(pad => pad.index);
    const current = positions.indexOf(index);
    let next = current;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = Math.min(positions.length - 1, current + 1);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = Math.max(0, current - 1);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = positions.length - 1;
    const target = positions[next];
    if (target === undefined) return;
    select(target);
    const buttons = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll('button');
    buttons?.[next]?.focus();
}
</script>

<style scoped>
.pp {
    display: inline-flex;
    gap: var(--sp-1);
    padding: 3px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-2);
    max-width: 100%;
    overflow-x: auto;
}
.pp__option {
    min-width: 32px;
    min-height: 24px;
    padding: 0 var(--sp-2);
    border: 1px solid transparent;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text-3);
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    cursor: pointer;
    transition: background var(--dur-1) var(--ease-out), color var(--dur-1) var(--ease-out);
}
.pp__option:hover {
    color: var(--color-text);
    background: var(--color-surface-3);
}
.pp__option--active,
.pp__option--active:hover {
    background: var(--color-surface-1);
    color: var(--color-text);
    border-color: var(--color-border-strong);
    box-shadow: var(--shadow-1);
}

@media (prefers-reduced-motion: reduce) {
    .pp__option {
        transition: none;
    }
}
</style>