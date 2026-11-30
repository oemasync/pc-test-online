<template>
  <div class="panel">
    <p class="panel__hint">
      {{ t('tests.display.gradient.hint') }}
    </p>
    <div class="ramps">
      <div
        v-for="ramp in ramps"
        :key="ramp.name"
        class="ramps__item"
      >
        <div
          class="ramps__bar"
          :style="{ background: ramp.value }"
          role="img"
          :aria-label="ramp.label"
        />
        <span class="ramps__label">{{ ramp.label }}</span>
      </div>
    </div>
    <div class="panel__row">
      <KitSwitch
        :model-value="banding"
        :label="t('tests.display.gradient.markBanding')"
        @update:model-value="banding = $event"
      />
    </div>
    <FullscreenRunner
      ref="runnerRef"
      :screens="screens"
      data-testid="gradients"
      @start="emit('start')"
      @defect="onDefect"
    />
    <p
      v-if="banding"
      class="panel__readout"
      data-testid="banding-visible"
    >
      {{ t('tests.display.gradient.marked') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { KitSwitch } from '@/ui/kit'
import FullscreenRunner from './FullscreenRunner.vue'
import { GRADIENT_SCREENS, steppedRampGradient } from './logic'

const emit = defineEmits<{
    (e: 'start'): void
    (e: 'update:banding', value: boolean): void
}>()

const { t } = useI18n()
const runnerRef = ref<InstanceType<typeof FullscreenRunner> | null>(null)
const banding = ref(false)

const STEPS = 32

const ramps = computed(() =>
    GRADIENT_SCREENS.map((g) => ({
        name: g.name,
        value: g.stepped ? steppedRampGradient(STEPS) : g.value,
        label: t(`tests.display.gradient.${g.name}`),
    })),
)

const screens = computed(() =>
    GRADIENT_SCREENS.map((g) => ({
        name: t(`tests.display.gradient.${g.name}`),
        value: g.stepped ? steppedRampGradient(STEPS) : g.value,
    })),
)

function onDefect(): void {
    banding.value = true
    emit('update:banding', true)
}

defineExpose({ banding })
</script>

<style scoped>
.panel {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
}

.panel__hint {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}

.panel__row {
    display: flex;
    gap: var(--sp-3);
    flex-wrap: wrap;
}

.panel__readout {
    font-size: var(--fs-xs);
    font-family: var(--font-mono);
    color: var(--color-warning);
}

.ramps {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    gap: var(--sp-2);
}

.ramps__item {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
}

.ramps__bar {
    height: 2.5rem;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
}

.ramps__label {
    font-size: var(--fs-2xs);
    color: var(--color-text-3);
    font-family: var(--font-mono);
}
</style>