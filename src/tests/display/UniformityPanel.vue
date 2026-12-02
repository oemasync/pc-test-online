<template>
  <div class="panel">
    <p class="panel__hint">
      {{ t('tests.display.uniformity.hint') }}
    </p>
    <div class="panel__row">
      <KitSwitch
        :model-value="grid"
        :label="t('tests.display.uniformity.grid')"
        @update:model-value="grid = $event"
      />
    </div>
    <FullscreenRunner
      ref="runnerRef"
      :screens="screens"
      :grid="grid"
      data-testid="uniformity"
      @start="emit('start')"
      @defect="onDefect"
    />
    <p
      v-if="defects.length"
      class="panel__readout"
      data-testid="uniformity-defects"
    >
      {{ t('tests.display.uniformity.marked') }}: {{ defectNames }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { KitSwitch } from '@/ui/kit'
import FullscreenRunner from './FullscreenRunner.vue'
import { UNIFORMITY_SCREENS } from './logic'

const emit = defineEmits<{
    (e: 'start'): void
    (e: 'update:defects', count: number): void
}>()

const { t } = useI18n()
const runnerRef = ref<InstanceType<typeof FullscreenRunner> | null>(null)
const grid = ref(false)
const defects = ref<string[]>([])
const screens = computed(() =>
    UNIFORMITY_SCREENS.map((s) => ({
        name: t(`tests.display.uniformity.${s.name}`),
        value: s.value,
    })),
)

const defectNames = computed(() => defects.value.join(', '))

function onDefect(name: string): void {
    if (!name || defects.value.includes(name)) return
    defects.value = [...defects.value, name]
    emit('update:defects', defects.value.length)
}

defineExpose({ defects })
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
    color: var(--color-text-2);
    font-variant-numeric: tabular-nums;
}
</style>