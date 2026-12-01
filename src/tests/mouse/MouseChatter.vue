<template>
  <div class="mdc">
    <div
      class="mdc__target"
      :class="{ 'is-hit': flash }"
      data-testid="chatter-target"
      @pointerdown.prevent.stop="onHit"
    >
      <span class="mdc__target-label">{{ t('tests.mouse.clickHere') }}</span>
      <span
        class="mdc__count mono"
        data-testid="chatter-count"
      >{{ count() }}</span>
    </div>

    <div class="mdc__timeline">
      <div class="mdc__track">
        <span
          v-for="(ms, i) in intervals"
          :key="i"
          class="mdc__dot"
          :class="{ 'is-chatter': ms < threshold }"
          :style="{ left: pct(ms) + '%' }"
          :title="`${Math.round(ms)} ms`"
        />
        <span
          class="mdc__threshold"
          :style="{ left: pct(threshold) + '%' }"
          aria-hidden="true"
        />
      </div>
      <div class="mdc__scale">
        <span>0</span>
        <span>{{ threshold }} ms</span>
        <span>{{ max }} ms</span>
      </div>
    </div>

    <p
      v-if="chatter.length"
      class="mdc__warn"
      data-testid="chatter-detected"
    >
      {{ t('tests.mouse.chatterDetected') }}
    </p>
    <ul
      v-if="chatter.length"
      class="mdc__list"
      data-testid="chatter-list"
    >
      <li
        v-for="(c, i) in chatter.slice(-6)"
        :key="i"
        class="mono"
      >
        {{ Math.round(c.intervalMs) }} ms
      </li>
    </ul>
    <p
      v-else
      class="mdc__ok"
    >
      {{ t('tests.mouse.noChatter') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  intervals: number[]
  chatter: { intervalMs: number }[]
  threshold: number
  max: number
}>()

const emit = defineEmits<{ (e: 'hit'): void }>()
const { t } = useI18n()
const flash = ref(false)
let flashTimer: ReturnType<typeof setTimeout> | null = null

function onHit(): void {
  emit('hit')
  flash.value = true
  if (flashTimer) clearTimeout(flashTimer)
  flashTimer = setTimeout(() => {
    flash.value = false
  }, 120)
}

const count = (): number => props.intervals.length

function pct(ms: number): string {
  const clamped = Math.min(props.max, Math.max(0, ms))
  return (clamped / props.max) * 100 + '%'
}
</script>

<style scoped>
.mdc {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}
.mdc__target {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--sp-3);
  min-height: 120px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-lg);
  background: var(--color-surface-1);
  cursor: pointer;
  transition:
    background var(--dur-1) var(--ease-out),
    box-shadow var(--dur-1) var(--ease-out);
}
.mdc__target:hover {
  background: var(--color-surface-3);
}
.mdc__target.is-hit {
  background: var(--color-accent-soft);
  box-shadow: 0 0 0 4px var(--color-accent-soft);
}
.mdc__target-label {
  font-size: var(--fs-sm);
  color: var(--color-text-2);
}
.mdc__count {
  font-size: var(--fs-2xl);
  font-weight: var(--fw-semibold);
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
}
.mdc__timeline {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
}
.mdc__track {
  position: relative;
  height: 22px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface-2);
}
.mdc__dot {
  position: absolute;
  top: 50%;
  width: 8px;
  height: 8px;
  margin-left: -4px;
  transform: translateY(-50%);
  border-radius: 50%;
  background: var(--color-accent);
}
.mdc__dot.is-chatter {
  background: var(--color-danger);
}
.mdc__threshold {
  position: absolute;
  top: -3px;
  bottom: -3px;
  width: 2px;
  background: var(--color-danger);
}
.mdc__scale {
  display: flex;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
}
.mdc__warn {
  font-size: var(--fs-sm);
  color: var(--color-danger);
}
.mdc__ok {
  font-size: var(--fs-sm);
  color: var(--color-success);
}
.mdc__list {
  margin: 0;
  padding-left: var(--sp-4);
  font-size: var(--fs-xs);
  color: var(--color-text-2);
}
@media (prefers-reduced-motion: reduce) {
  .mdc__target {
    transition: none;
  }
}
</style>