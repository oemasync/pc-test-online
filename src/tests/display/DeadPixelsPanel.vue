<template>
  <div class="panel">
    <p class="panel__hint">
      {{ t('tests.display.deadPixels.hint') }}
    </p>
    <FullscreenRunner
      ref="runnerRef"
      :screens="screens"
      :grid="false"
      data-testid="dead-pixels"
      @start="emit('start')"
      @defect="onDefect"
    />
    <p
      v-if="defects.length"
      class="panel__readout"
      data-testid="dead-pixel-defects"
    >
      {{ t('tests.display.deadPixels.marked') }}: {{ defectNames }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import FullscreenRunner from './FullscreenRunner.vue'
import { DISPLAY_COLORS } from './logic'

const emit = defineEmits<{
    (e: 'start'): void
    (e: 'update:defects', count: number): void
}>()

const { t } = useI18n()
const runnerRef = ref<InstanceType<typeof FullscreenRunner> | null>(null)
const defects = ref<string[]>([])
const screens = computed(() =>
    DISPLAY_COLORS.map((c) => ({
        name: t(`tests.display.deadPixels.${c.name}`),
        value: c.value,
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

.panel__readout {
    font-size: var(--fs-xs);
    font-family: var(--font-mono);
    color: var(--color-text-2);
    font-variant-numeric: tabular-nums;
}
</style>