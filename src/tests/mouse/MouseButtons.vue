<template>
  <div class="mb">
    <div class="mb__buttons">
      <div
        v-for="i in 5"
        :key="i"
        class="mb__tile"
        :class="tileClass(i - 1)"
        :data-testid="`mouse-button-${i - 1}`"
      >
        <span class="mb__tile-label">{{ buttonName(i - 1) }}</span>
        <span
          v-if="isTested(i - 1)"
          class="mb__tile-check"
          aria-hidden="true"
        >✓</span>
      </div>
    </div>
    <!-- D3: the wheel's four directions are reported by the legend under the pad
         and by Readings, so this card no longer repeats them as indicators. -->
    <!-- Back/forward is the one check a mouse may not have; the skip control
         lives beside it rather than in a bar under the stage. -->
    <div class="mb__backforward">
      <span
        class="mb__bf-label"
        data-testid="check-backForward"
      >{{ t('tests.mouse.checkBackForward') }}</span>
      <slot name="skip" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  tested: ReadonlySet<number>
  pressed: ReadonlySet<number>
  present: number
  deltaMode: number | null
}>()

const { t } = useI18n()

function buttonName(i: number): string {
  switch (i) {
    case 0:
      return t('tests.mouse.buttonLeft')
    case 1:
      return t('tests.mouse.buttonMiddle')
    case 2:
      return t('tests.mouse.buttonRight')
    case 3:
      return t('tests.mouse.buttonBack')
    default:
      return t('tests.mouse.buttonForward')
  }
}

function isTested(i: number): boolean {
  return props.tested.has(i)
}

function tileClass(i: number): string {
  const parts = ['mb__tile']
  if (props.pressed.has(i)) parts.push('is-pressed')
  else if (props.tested.has(i)) parts.push('is-tested')
  if (i >= 3 && props.present <= 3) parts.push('is-absent')
  return parts.join(' ')
}
</script>

<style scoped>
.mb {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}
.mb__buttons {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: var(--sp-2);
}
.mb__tile {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 56px;
  padding: var(--sp-2);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  background: var(--color-surface-1);
  color: var(--color-text-2);
  font-size: var(--fs-xs);
  text-align: center;
  transition:
    background var(--dur-1) var(--ease-out),
    color var(--dur-1) var(--ease-out),
    border-color var(--dur-1) var(--ease-out),
    box-shadow var(--dur-1) var(--ease-out);
}
.mb__tile:hover {
  background: var(--color-surface-3);
}
.mb__tile.is-tested {
  background: var(--color-accent-soft);
  border-color: var(--color-accent-line);
  color: var(--color-accent-text);
}
.mb__tile.is-pressed {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: var(--color-on-accent);
  box-shadow: 0 0 0 4px var(--color-accent-soft);
}
.mb__tile.is-absent {
  display: none;
}
.mb__tile-check {
  position: absolute;
  top: 2px;
  right: 4px;
  font-size: var(--fs-2xs);
}
.mb__backforward {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-2);
  flex-wrap: wrap;
  padding: var(--sp-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-2);
}
.mb__bf-label {
  font-size: var(--fs-xs);
  color: var(--color-text-2);
}
@media (max-width: 640px) {
  .mb__buttons {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (prefers-reduced-motion: reduce) {
  .mb__tile {
    transition: none;
  }
}
</style>