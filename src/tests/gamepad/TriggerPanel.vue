<template>
  <div class="tp">
    <div
      v-for="side in sides"
      :key="side.key"
      class="tp__item"
    >
      <KitMeter
        :value="side.range.max * 100"
        :min="0"
        :max="100"
        :label="side.label"
        height="sm"
        :zones="zones"
        :show-value="false"
      />
      <div class="tp__readout">
        <span class="tp__name">{{ side.label }}</span>
        <span class="tp__value">{{ side.span }}</span>
      </div>
      <div class="tp__sub">
        <span>{{ t('tests.gamepad.min') }} {{ percent(side.range.min) }}</span>
        <span>{{ t('tests.gamepad.max') }} {{ percent(side.range.max) }}</span>
        <span
          class="tp__full"
          :class="{ 'tp__full--on': side.range.fullRange }"
        >{{ t('tests.gamepad.fullRange') }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import KitMeter from '@/ui/kit/KitMeter.vue';
import type { TriggerRange } from './logic';
import { triggerSpanLabel } from './logic';

const props = defineProps<{
    left: TriggerRange;
    right: TriggerRange;
}>();

const { t } = useI18n();

const zones = [{ from: 0, tone: 'danger' as const }];

const sides = computed(() => [
    { key: 'left', label: t('tests.gamepad.triggerLeft'), range: props.left, span: span(props.left) },
    { key: 'right', label: t('tests.gamepad.triggerRight'), range: props.right, span: span(props.right) },
]);

function span(range: TriggerRange): string {
    const text = triggerSpanLabel(range);
    return text === '—' ? text : text;
}

function percent(value: number): string {
    if (!Number.isFinite(value)) return '—';
    return `${Math.round(value * 100)}%`;
}
</script>

<style scoped>
.tp {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: var(--sp-4);
}
.tp__item {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3);
    background: var(--color-surface-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
}
.tp__readout {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--sp-2);
}
.tp__name {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
.tp__value {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: var(--fs-lg);
    font-weight: var(--fw-semibold);
    color: var(--color-text);
}
.tp__sub {
    display: flex;
    gap: var(--sp-3);
    font-size: var(--fs-xs);
    color: var(--color-text-3);
    font-variant-numeric: tabular-nums;
}
.tp__full {
    margin-left: auto;
    /* text-3, not text-4: tokens.css marks text-4 decorative-only, and this
       label is 11px body text that has to clear 4.5:1. */
    color: var(--color-text-3);
}
.tp__full--on {
    color: var(--color-success);
}
</style>