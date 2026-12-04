<template>
  <div class="kb-roll">
    <p class="kb-roll__prompt">
      {{ t('tests.keyboard.rolloverPrompt') }}
    </p>
    <ul class="kb-roll__combos">
      <li
        v-for="combo in combos"
        :key="combo.id"
        class="kb-roll__combo"
        :class="{ 'is-complete': isComplete(combo) }"
      >
        <div class="kb-roll__combo-head">
          <span class="kb-roll__combo-label">{{ t(combo.labelKey) }}</span>
          <span
            class="kb-roll__combo-count"
            :class="{ 'is-ok': isComplete(combo) }"
          >{{ progressLabel(combo) }}</span>
        </div>
        <div class="kb-roll__keys">
          <KitKbd
            v-for="code in combo.codes"
            :key="code"
            class="kb-roll__kbd"
            :class="{ 'is-held': held.has(code) }"
          >
            {{ keyLabel(code) }}
          </KitKbd>
        </div>
      </li>
    </ul>
    <div
      class="kb-roll__result"
      data-testid="rollover-result"
    >
      <span class="kb-roll__result-label">{{ t('tests.keyboard.rolloverResult') }}</span>
      <span
        class="kb-roll__result-value"
        :class="resultTone()"
      >{{ resultLabel() }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import KitKbd from '@/ui/kit/KitKbd.vue'
import { useI18n } from 'vue-i18n'
import { comboComplete, comboProgress, type RolloverCombo } from './layout'

const props = defineProps<{
  combos: RolloverCombo[]
  held: ReadonlySet<string>
  keyLabel: (code: string) => string
  /** Best result so far: codes registered simultaneously for the active combo. */
  bestHeld: number
  bestTotal: number
  hasResult: boolean
}>()

const { t } = useI18n()

function isComplete(combo: RolloverCombo): boolean {
  return comboComplete(combo, props.held)
}

function progressLabel(combo: RolloverCombo): string {
  const done = comboProgress(combo, props.held).length
  return `${done} / ${combo.codes.length}`
}

const resultLabel = (): string => {
  if (!props.hasResult) return t('tests.keyboard.rolloverNotRun')
  if (props.bestTotal > 0 && props.bestHeld >= props.bestTotal) {
    return t('tests.keyboard.rolloverPass', { n: props.bestTotal })
  }
  return t('tests.keyboard.rolloverPartial', { held: props.bestHeld, n: props.bestTotal })
}

const resultTone = (): string => {
  if (!props.hasResult) return 'is-idle'
  if (props.bestTotal > 0 && props.bestHeld >= props.bestTotal) return 'is-ok'
  return 'is-warn'
}
</script>

<style scoped>
.kb-roll {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}
.kb-roll__prompt {
  font-size: var(--fs-sm);
  color: var(--color-text-2);
  max-width: 62ch;
}
.kb-roll__combos {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}
.kb-roll__combo {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  padding: var(--sp-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-1);
}
.kb-roll__combo.is-complete {
  border-color: var(--color-success-line);
  background: var(--color-success-soft);
}
.kb-roll__combo-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-3);
}
.kb-roll__combo-label {
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  color: var(--color-text);
}
.kb-roll__combo-count {
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.kb-roll__combo-count.is-ok {
  color: var(--color-success);
}
.kb-roll__keys {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-1-5);
}
.kb-roll__kbd.is-held {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: var(--color-on-accent);
  box-shadow: 0 0 0 4px var(--color-accent-soft);
}
.kb-roll__result {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-2);
}
.kb-roll__result-label {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.kb-roll__result-value {
  font-family: var(--font-mono);
  font-size: var(--fs-md);
  font-weight: var(--fw-semibold);
  font-variant-numeric: tabular-nums;
}
.kb-roll__result-value.is-idle {
  color: var(--color-text-3);
}
.kb-roll__result-value.is-ok {
  color: var(--color-success);
}
.kb-roll__result-value.is-warn {
  color: var(--color-warning);
}
</style>