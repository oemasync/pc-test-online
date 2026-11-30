<template>
  <div class="mdrag">
    <div
      ref="track"
      class="mdrag__track"
      data-testid="drag-track"
    >
      <div
        class="mdrag__slot mdrag__slot--a"
        data-testid="drag-slot-a"
      >
        <span class="mdrag__slot-label">A</span>
      </div>
      <div class="mdrag__line" />
      <div
        class="mdrag__slot mdrag__slot--b"
        data-testid="drag-slot-b"
      >
        <span class="mdrag__slot-label">B</span>
      </div>
      <div
        class="mdrag__chip"
        :class="{ 'is-dragging': dragging, 'is-done': completed }"
        :style="{ left: chipX + '%', top: chipY + '%' }"
        data-testid="drag-box"
        @pointerdown.prevent.stop="onDown"
      >
        {{ completed ? '✓' : '⠿' }}
      </div>
    </div>
    <div class="mdrag__readout">
      <span class="mdrag__label">{{ t('tests.mouse.dragDistance') }}</span>
      <span
        class="mdrag__value mono"
        data-testid="drag-distance"
      >{{ Math.round(distance) }}</span>
      <span
        v-if="completed"
        class="mdrag__done"
        data-testid="drag-done"
      >{{ t('tests.mouse.dragDone') }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  dragging: boolean
  completed: boolean
  distance: number
  /** Chip position in % of the track. */
  chipX: number
  chipY: number
}>()

const emit = defineEmits<{
  (e: 'down', ev: PointerEvent): void
}>()

const { t } = useI18n()
const track = ref<HTMLElement | null>(null)

function onDown(ev: PointerEvent): void {
  emit('down', ev)
}

defineExpose({ track, props })
</script>

<style scoped>
.mdrag {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}
.mdrag__track {
  position: relative;
  height: 160px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background:
    linear-gradient(var(--color-border) 1px, transparent 1px) 0 0 / 100% 20px,
    linear-gradient(90deg, var(--color-border) 1px, transparent 1px) 0 0 / 20px 100%,
    var(--color-surface-2);
  overflow: hidden;
  touch-action: none;
}
.mdrag__slot {
  position: absolute;
  top: 50%;
  width: 64px;
  height: 64px;
  transform: translateY(-50%);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
}
.mdrag__slot--a {
  left: 8%;
}
.mdrag__slot--b {
  right: 8%;
}
.mdrag__slot-label {
  font-family: var(--font-mono);
  font-size: var(--fs-sm);
  color: var(--color-text-3);
}
.mdrag__line {
  position: absolute;
  top: 50%;
  left: 16%;
  right: 16%;
  height: 2px;
  transform: translateY(-50%);
  background: var(--color-border);
}
.mdrag__chip {
  position: absolute;
  width: 44px;
  height: 44px;
  margin: -22px 0 0 -22px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-surface-1);
  color: var(--color-text-2);
  cursor: grab;
  user-select: none;
  touch-action: none;
  transition:
    background var(--dur-1) var(--ease-out),
    box-shadow var(--dur-1) var(--ease-out);
}
.mdrag__chip.is-dragging {
  cursor: grabbing;
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: var(--color-on-accent);
  box-shadow: 0 0 0 4px var(--color-accent-soft);
}
.mdrag__chip.is-done {
  background: var(--color-success-soft);
  border-color: var(--color-success-line);
  color: var(--color-success);
  cursor: default;
}
.mdrag__readout {
  display: flex;
  align-items: baseline;
  gap: var(--sp-2);
}
.mdrag__label {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.mdrag__value {
  font-size: var(--fs-lg);
  font-weight: var(--fw-semibold);
  font-variant-numeric: tabular-nums;
}
.mdrag__done {
  font-size: var(--fs-xs);
  color: var(--color-success);
}
@media (prefers-reduced-motion: reduce) {
  .mdrag__chip {
    transition: none;
  }
}
</style>