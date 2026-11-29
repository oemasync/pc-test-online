<template>
  <div class="kb-ev">
    <div class="kb-ev__head">
      <h3 class="kb-ev__title">
        {{ t('tests.keyboard.eventLog') }}
      </h3>
      <KitButton
        variant="ghost"
        size="sm"
        data-testid="keyboard-log-clear"
        :disabled="events.length === 0"
        @click="emit('clear')"
      >
        {{ t('tests.keyboard.eventClear') }}
      </KitButton>
    </div>
    <ol
      v-if="events.length"
      class="kb-ev__list"
      data-testid="keyboard-event-log"
    >
      <li
        v-for="(e, i) in events"
        :key="`${e.code}-${e.type}-${e.timestamp}-${i}`"
        class="kb-ev__row"
      >
        <span
          class="kb-ev__dot"
          :class="e.type === 'down' ? 'is-down' : 'is-up'"
          aria-hidden="true"
        />
        <span class="kb-ev__code">{{ e.code }}</span>
        <span class="kb-ev__key">{{ e.key }}</span>
        <span
          class="kb-ev__type"
          :class="e.type"
        >{{ e.type === 'down' ? t('tests.keyboard.eventDown') : t('tests.keyboard.eventUp') }}</span>
        <span class="kb-ev__dt">{{ deltaLabel(e) }}</span>
      </li>
    </ol>
    <p
      v-else
      class="kb-ev__empty"
    >
      {{ t('tests.keyboard.eventEmpty') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import KitButton from '@/ui/kit/KitButton.vue'
import { useI18n } from 'vue-i18n'
import type { KeyboardEventRecord } from './logic'

const props = defineProps<{
  events: KeyboardEventRecord[]
}>()

const emit = defineEmits<{ (e: 'clear'): void }>()
const { t } = useI18n()

/** Delta to the previous event in the list (newest first), in ms. */
function deltaLabel(e: KeyboardEventRecord): string {
  const idx = props.events.indexOf(e)
  const prev = idx >= 0 ? props.events[idx + 1] : undefined
  if (!prev) return '—'
  const d = Math.round(e.timestamp - prev.timestamp)
  return `${d > 0 ? '+' : ''}${d}`
}
</script>

<style scoped>
.kb-ev {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  min-width: 0;
}
.kb-ev__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-2);
}
.kb-ev__title {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--color-text);
}
.kb-ev__list {
  list-style: none;
  margin: 0;
  padding: 0;
  /* Fixed height with its own scroll so a long log never runs off the panel. */
  max-height: 260px;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-variant-numeric: tabular-nums;
}
.kb-ev__row {
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) auto auto auto;
  align-items: center;
  gap: var(--sp-2);
  padding: var(--sp-1) var(--sp-2);
  border-radius: var(--radius-xs);
  background: var(--color-surface-2);
}
.kb-ev__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}
.kb-ev__dot.is-down {
  background: var(--color-accent);
}
.kb-ev__dot.is-up {
  background: var(--color-border-strong);
}
.kb-ev__code {
  color: var(--color-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kb-ev__key {
  color: var(--color-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kb-ev__type {
  font-size: var(--fs-2xs);
  text-transform: uppercase;
  letter-spacing: var(--ls-wide);
}
.kb-ev__type.down {
  color: var(--color-accent-text);
}
.kb-ev__type.up {
  color: var(--color-text-4);
}
.kb-ev__dt {
  color: var(--color-text-3);
  text-align: right;
  min-width: 3.5ch;
}
.kb-ev__empty {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
</style>