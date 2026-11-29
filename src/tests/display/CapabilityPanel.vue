<template>
  <div class="panel">
    <div class="badges">
      <KitBadge
        :tone="hdr ? 'accent' : 'neutral'"
        dot
      >
        {{ hdr ? t('tests.display.colour.hdrHigh') : t('tests.display.colour.hdrStandard') }}
      </KitBadge>
      <KitBadge
        v-for="b in queryBadges"
        :key="b.key"
        :tone="b.on ? 'success' : 'neutral'"
      >
        {{ b.label }}
      </KitBadge>
      <KitBadge tone="neutral">
        {{ resolution }}
      </KitBadge>
    </div>

    <div class="swatches">
      <div class="swatches__item">
        <div
          class="swatches__square swatches__square--p3"
          role="img"
          :aria-label="t('tests.display.colour.p3Swatch')"
        />
        <span class="swatches__label">{{ t('tests.display.colour.p3Swatch') }}</span>
      </div>
      <div class="swatches__item">
        <div
          class="swatches__square swatches__square--srgb"
          role="img"
          :aria-label="t('tests.display.colour.srgbSwatch')"
        />
        <span class="swatches__label">{{ t('tests.display.colour.srgbSwatch') }}</span>
      </div>
    </div>

    <p class="panel__hint">
      {{ t('tests.display.colour.explain') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { KitBadge } from '@/ui/kit'
import { displayCapabilityFromMediaQueries, formatResolution, normalizeDevicePixelRatio } from './logic'
import type { DisplayCapability } from './logic'

const emit = defineEmits<{ (e: 'update:capability', value: DisplayCapability): void }>()

const { t } = useI18n()
const capability = ref<DisplayCapability | null>(null)
const dpr = ref(normalizeDevicePixelRatio(window.devicePixelRatio || 1))
const screen = ref({ width: window.screen.width, height: window.screen.height })
const contrast = ref(false)
const inverted = ref(false)

const hdr = computed(() => capability.value?.dynamicRange === 'high')
const resolution = computed(() =>
    formatResolution(screen.value.width, screen.value.height, dpr.value),
)

const queryBadges = computed(() => [
    { key: 'contrast', label: t('tests.display.colour.prefersContrast'), on: contrast.value },
    { key: 'inverted', label: t('tests.display.colour.invertedColors'), on: inverted.value },
    { key: 'p3', label: t('tests.display.colour.p3'), on: capability.value?.colorGamut !== 'srgb' },
])

function read(): void {
    const dynamicRangeHigh = window.matchMedia?.('(dynamic-range: high)').matches ?? false
    const colorGamutP3 = window.matchMedia?.('(color-gamut: p3)').matches ?? false
    const colorGamutRec2020 = window.matchMedia?.('(color-gamut: rec2020)').matches ?? false
    capability.value = displayCapabilityFromMediaQueries({
        dynamicRangeHigh,
        colorGamutP3,
        colorGamutRec2020,
    })
    contrast.value = window.matchMedia?.('(prefers-contrast: more)').matches ?? false
    inverted.value = window.matchMedia?.('(inverted-colors: inverted)').matches ?? false
    dpr.value = normalizeDevicePixelRatio(window.devicePixelRatio || 1)
    screen.value = { width: window.screen.width, height: window.screen.height }
    if (capability.value) emit('update:capability', capability.value)
}

onMounted(read)

defineExpose({ capability })
</script>

<style scoped>
.panel {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
}

.badges {
    display: flex;
    gap: var(--sp-2);
    flex-wrap: wrap;
    align-items: center;
}

.swatches {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    gap: var(--sp-3);
}

.swatches__item {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
}

.swatches__square {
    height: 5rem;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
}

.swatches__square--p3 {
    background: color(display-p3 1 0 0);
}

.swatches__square--srgb {
    background: rgb(255 0 0);
}

.swatches__label {
    font-size: var(--fs-2xs);
    color: var(--color-text-3);
    font-family: var(--font-mono);
}

.panel__hint {
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
</style>