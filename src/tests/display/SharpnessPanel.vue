<template>
  <div class="panel">
    <p class="panel__hint">
      {{ t('tests.display.sharpness.hint') }}
    </p>
    <div class="patterns">
      <div
        v-for="pattern in patterns"
        :key="pattern.name"
        class="patterns__item"
      >
        <canvas
          :ref="(el) => setCanvas(pattern.name, el)"
          class="patterns__canvas"
          role="img"
          :aria-label="pattern.label"
          data-testid="sharpness-canvas"
        />
        <span class="patterns__label">{{ pattern.label }}</span>
      </div>
    </div>
    <div class="panel__row">
      <KitSwitch
        :model-value="defect"
        :label="t('tests.display.sharpness.markDefect')"
        @update:model-value="defect = $event"
      />
    </div>
    <FullscreenRunner
      ref="runnerRef"
      :screens="screens"
      data-testid="sharpness"
      @defect="markDefect"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { KitSwitch } from '@/ui/kit'
import FullscreenRunner from './FullscreenRunner.vue'
import { SHARPNESS_COLORS, SHARPNESS_PATTERNS } from './logic'

const emit = defineEmits<{ (e: 'update:defect', value: boolean): void }>()

const { t } = useI18n()
const runnerRef = ref<InstanceType<typeof FullscreenRunner> | null>(null)
const defect = ref(false)

const canvases = new Map<string, HTMLCanvasElement>()
let observer: ResizeObserver | null = null

const patterns = computed(() =>
    SHARPNESS_PATTERNS.map((p) => ({ name: p.name, label: t(`tests.display.sharpness.${p.name}`) })),
)

const screens = computed(() =>
    SHARPNESS_PATTERNS.map((p) => ({
        name: t(`tests.display.sharpness.${p.name}`),
        value: SHARPNESS_COLORS.background,
    })),
)

function setCanvas(name: string, el: unknown): void {
    if (el instanceof HTMLCanvasElement) {
        canvases.set(name, el)
        draw(name)
    }
}

function draw(name: string): void {
    const canvas = canvases.get(name)
    if (!canvas) return
    const dpr = window.devicePixelRatio || 1
    const cssW = canvas.clientWidth || 320
    const cssH = 120
    canvas.width = Math.max(1, Math.round(cssW * dpr))
    canvas.height = Math.max(1, Math.round(cssH * dpr))
    canvas.style.height = `${cssH}px`
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = SHARPNESS_COLORS.background
    ctx.fillRect(0, 0, cssW, cssH)
    ctx.fillStyle = SHARPNESS_COLORS.foreground
    ctx.strokeStyle = SHARPNESS_COLORS.foreground

    if (name === 'checkerboard') {
        const size = 1 / dpr
        for (let y = 0; y < cssH; y += size) {
            for (let x = 0; x < cssW; x += size) {
                if (Math.round(x / size) % 2 === Math.round(y / size) % 2) {
                    ctx.fillRect(x, y, size, size)
                }
            }
        }
    } else if (name === 'lines') {
        ctx.lineWidth = 1 / dpr
        for (let x = 0; x < cssW; x += 2 / dpr) {
            ctx.beginPath()
            ctx.moveTo(x, 0)
            ctx.lineTo(x, cssH)
            ctx.stroke()
        }
    } else {
        ctx.fillStyle = SHARPNESS_COLORS.foreground
        ctx.font = '10px var(--font-mono, monospace)'
        ctx.fillText('The quick brown fox 10px', 8, 22)
        ctx.font = '12px var(--font-mono, monospace)'
        ctx.fillText('The quick brown fox 12px', 8, 44)
        ctx.font = '14px var(--font-mono, monospace)'
        ctx.fillText('The quick brown fox 14px', 8, 68)
        ctx.font = '16px var(--font-mono, monospace)'
        ctx.fillText('The quick brown fox 16px', 8, 94)
    }
}

function redrawAll(): void {
    for (const name of canvases.keys()) draw(name)
}

function markDefect(): void {
    defect.value = true
}

watch(defect, (v) => emit('update:defect', v))

onMounted(() => {
    redrawAll()
    if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(() => redrawAll())
        for (const c of canvases.values()) observer.observe(c)
    }
})

onUnmounted(() => {
    observer?.disconnect()
    observer = null
    canvases.clear()
})

defineExpose({ defect })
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

.patterns {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    gap: var(--sp-2);
}

.patterns__item {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    min-width: 0;
}

.patterns__canvas {
    display: block;
    width: 100%;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface-1);
}

.patterns__label {
    font-size: var(--fs-2xs);
    color: var(--color-text-3);
    font-family: var(--font-mono);
}
</style>