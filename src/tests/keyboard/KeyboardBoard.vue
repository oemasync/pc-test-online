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
      :data-w="k.w"
      :title="fullLabel(k)"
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

/**
 * The board is an absolutely positioned grid in key units: 1u is
 * containerWidth / layout.units, so each cap gets its true relative width and
 * nothing is ever squeezed by a flow layout. `container-type: inline-size`
 * lets the cap font size be expressed in cqw and scale with the board.
 */
const boardStyle = computed(() => ({
  aspectRatio: `${props.layout.units} / ${props.layout.unitHeight}`,
  '--kb-units': String(props.layout.units),
}))

function keyStyle(k: LayoutKey): Record<string, string> {
  const u = props.layout.units
  const h = props.layout.unitHeight
  return {
    left: `calc(${(k.x / u) * 100}% + 1px)`,
    top: `calc(${(k.y / h) * 100}% + 1px)`,
    width: `calc(${(k.w / u) * 100}% - 2px)`,
    height: `calc(${(k.h / h) * 100}% - 2px)`,
    // The legend shrinks to fit its own cap, so a 5-character legend on a 1u
    // key stays inside the cap instead of being clipped.
    '--kb-len': String(legend(k).length),
    '--kb-w': String(k.w),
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

/** Hover/aria tooltip: the full name, useful where the cap shows a glyph. */
function fullLabel(k: LayoutKey): string {
  return k.display ?? k.label
}

function focusBoard(): void {
  board.value?.focus()
}

defineExpose({ board })
</script>

<style scoped>
.kb {
  position: relative;
  width: 100%;
  max-width: 100%;
  outline: none;
  border-radius: var(--radius-md);
  container-type: inline-size;
}
.kb:focus-visible {
  box-shadow: var(--focus-ring);
}
.kb__key {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  background: var(--color-surface-1);
  color: var(--color-text-2);
  font-family: var(--font-mono);
  /* 0.42u where 1u = 100cqw / units, floored at --fs-2xs (11px) so a legend
     never renders as a 9px speck, then reduced further when the legend is
     long for its cap. Overflow is ellipsised, not silently clipped. */
  font-size: clamp(
    var(--fs-2xs),
    min(
      calc(42cqw / var(--kb-units)),
      calc((var(--kb-w, 1) * 100cqw / var(--kb-units) - 4px) / (var(--kb-len, 1) * 0.62))
    ),
    13px
  );
  line-height: 1.1;
  text-align: center;
  overflow: hidden;
  transition:
    background var(--dur-1) var(--ease-out),
    color var(--dur-1) var(--ease-out),
    border-color var(--dur-1) var(--ease-out),
    box-shadow var(--dur-1) var(--ease-out);
}
.kb__legend {
  /* The font size is derived from the cap width, but the floor is --fs-2xs
     (11px), so a long legend on a narrow cap can still be wider than the cap:
     ellipsise it rather than hard-clipping mid-glyph at 390px. The span fills
     the cap so overflow is measurable. */
  display: block;
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 0;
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
/* Held: solid accent fill, on-accent text, glow. */
.kb__key.is-pressed {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: var(--color-on-accent);
  box-shadow: 0 0 0 4px var(--color-accent-soft);
}
.kb__key.is-pressed .kb__check {
  color: var(--color-on-accent);
}
/* Phone: the board keeps 1u = 28px and scrolls sideways instead of shrinking
   the legends into unreadable specks. Tested keys read by fill/tone here; the
   corner check glyph would sit on top of the legend at this size. */
@media (max-width: 639px) {
  /* 30px per unit, not 28: keyStyle takes 2px off each cap for the gap, so a
     1u key lands on exactly 28px of rendered width. */
  .kb {
    min-width: calc(var(--kb-units) * 30px);
  }
  .kb__key {
    font-size: clamp(
      var(--fs-2xs),
      min(
        calc(42cqw / var(--kb-units)),
        calc((var(--kb-w, 1) * 100cqw / var(--kb-units) - 4px) / (var(--kb-len, 1) * 0.62))
      ),
      13px
    );
  }
  .kb__check {
    display: none;
  }
  /* The corner glyph is gone at this size, so the tested state has to read by
     tone alone. 50% success over surface-2 is the strongest mix that still
     clears 4.5:1 for the legend (dark 4.58:1, light 7.85:1); the fill alone is
     3.36:1 against an untested cap in dark but only 2.26:1 in light, so the
     1px success border carries the boundary there (10.16:1 dark, 5.48:1 light).
     The pressed cap stays solid accent, 5.57:1 / 7.85:1 away from this fill. */
  .kb__key.is-tested {
    background: color-mix(in srgb, var(--color-success) 50%, var(--color-surface-2));
    border-color: var(--color-success);
  }
}
@media (prefers-reduced-motion: reduce) {
  .kb__key {
    transition: none;
  }
}
</style>
