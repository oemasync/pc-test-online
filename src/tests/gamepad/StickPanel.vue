<template>
  <div class="sp">
    <div class="sp__canvas-wrap">
      <canvas
        ref="canvasEl"
        class="sp__canvas"
        role="img"
        :aria-label="ariaLabel"
      />
    </div>
    <div class="sp__legend">
      <span
        class="sp__legend-item"
        :class="`sp__legend-item--${driftTone}`"
      >
        <span class="sp__legend-label">{{ t('tests.gamepad.drift') }}</span>
        <span class="sp__legend-value">{{ driftText }}</span>
      </span>
      <span class="sp__legend-item">
        <span class="sp__legend-label">{{ t('tests.gamepad.circularity') }}</span>
        <span class="sp__legend-value">{{ circularityText }}</span>
      </span>
      <span class="sp__legend-item">
        <span class="sp__legend-label">{{ t('tests.gamepad.reach') }}</span>
        <span class="sp__legend-value">{{ reachText }}</span>
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReducedMotion } from '@/lib/useReducedMotion';
import type { CircularityResult, StickDriftResult, StickPoint } from './logic';
import { circularityReach, driftPercent, driftTone } from './logic';

const props = defineProps<{
    title: string;
    x: number;
    y: number;
    drift: StickDriftResult;
    circularity: CircularityResult;
    samples: StickPoint[];
    sampled: readonly boolean[];
    restCount: number;
    deadzone: number;
}>();

const { t } = useI18n();
const { reduced } = useReducedMotion();

const canvasEl = ref<HTMLCanvasElement | null>(null);

interface Palette {
    line: string;
    grid: string;
    accent: string;
    accentSoft: string;
    surface: string;
    dot: string;
    path: string;
    danger: string;
    warning: string;
    success: string;
}

function readPalette(): Palette {
    const styles = getComputedStyle(document.documentElement);
    const get = (name: string, fallback: string): string => styles.getPropertyValue(name).trim() || fallback;
    return {
        line: get('--color-border', '#3f3f46'),
        grid: get('--color-border-soft', '#27272a'),
        accent: get('--color-accent', '#fafafa'),
        accentSoft: get('--color-accent-soft', 'rgba(255, 255, 255, 0.07)'),
        surface: get('--color-surface-1', '#18181b'),
        dot: get('--color-accent-text', '#e4e4e7'),
        path: get('--color-accent-line', 'rgba(255, 255, 255, 0.22)'),
        danger: get('--color-danger', '#f87171'),
        warning: get('--color-warning', '#fbbf24'),
        success: get('--color-success', '#34d399'),
    };
}

let palette: Palette = readPalette();
let raf = 0;
let observer: ResizeObserver | null = null;
let themeObserver: MutationObserver | null = null;
let lastDraw = 0;
let dirty = true;

const driftPct = computed(() => driftPercent(props.drift.meanOffset));
const tone = computed(() => driftTone(driftPct.value));

const driftText = computed(() =>
    props.restCount === 0 ? '—' : `${format(driftPct.value, 1)}%`,
);

const circularityText = computed(() => {
    const c = props.circularity;
    if (c.coveredSectors === 0) return '—';
    return `${Math.round(c.coverage * 100)}%`;
});

/* Reach is the mean radius the stick actually reached, as a percentage of the
   rim. Every number on screen carries its own label; a bare "8% · 36.0%"
   left the second value unexplained. */
const reachText = computed(() => {
    const reach = circularityReach(props.circularity);
    return reach === null ? '—' : `${reach}%`;
});

const ariaLabel = computed(() =>
    t('tests.gamepad.a11yStick', {
        name: props.title,
        x: format(props.x, 2),
        y: format(props.y, 2),
        drift: format(driftPct.value, 1),
    }),
);

function format(value: number, digits: number): string {
    if (!Number.isFinite(value)) return '—';
    return value.toLocaleString(undefined, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    });
}

function resize(): void {
    const canvas = canvasEl.value;
    if (!canvas) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || 200;
    const height = canvas.clientHeight || 200;
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
    }
    dirty = true;
}

function draw(): void {
    const canvas = canvasEl.value;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const size = canvas.width / dpr;
    if (size <= 0) return;
    const c = size / 2;
    const radius = c - 12 * dpr;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(dpr, dpr);

    // boundary
    ctx.beginPath();
    ctx.arc(c, c, radius, 0, Math.PI * 2);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.line;
    ctx.stroke();

    // crosshair
    ctx.beginPath();
    ctx.moveTo(c - radius, c);
    ctx.lineTo(c + radius, c);
    ctx.moveTo(c, c - radius);
    ctx.lineTo(c, c + radius);
    ctx.strokeStyle = palette.grid;
    ctx.stroke();

    // deadzone circle
    const deadzoneRatio = Math.min(1, Math.max(0, props.deadzone));
    if (deadzoneRatio > 0) {
        ctx.beginPath();
        ctx.arc(c, c, radius * deadzoneRatio, 0, Math.PI * 2);
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = palette.grid;
        ctx.stroke();
        ctx.setLineDash([]);
    }

    // recorded outer path of rotation
    const samples = props.sampled;
    if (samples.length > 0 && samples.some(Boolean)) {
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < samples.length; i += 1) {
            if (!samples[i]) {
                started = false;
                continue;
            }
            const angle = (i / samples.length) * Math.PI * 2 - Math.PI;
            const r = (props.circularity.radii[i] ?? 0) * radius;
            const px = c + Math.cos(angle) * r;
            const py = c + Math.sin(angle) * r;
            if (!started) {
                ctx.moveTo(px, py);
                started = true;
            } else {
                ctx.lineTo(px, py);
            }
        }
        ctx.strokeStyle = palette.path;
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.85;
        ctx.stroke();
        ctx.globalAlpha = 1;
    }

    // current position dot
    const px = c + Math.max(-1, Math.min(1, props.x)) * radius;
    const py = c + Math.max(-1, Math.min(1, props.y)) * radius;
    const dotColor =
        tone.value === 'danger'
            ? palette.danger
            : tone.value === 'warning'
              ? palette.warning
              : tone.value === 'success'
                ? palette.success
                : palette.dot;
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = dotColor;
    ctx.shadowColor = dotColor;
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.shadowBlur = 0;

    dirty = false;
}

function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    // Decorative redraws are capped; reduced motion redraws only on change.
    const interval = reduced.value ? 1000 : 32;
    if (!dirty && now - lastDraw < interval) return;
    if (now - lastDraw < interval) return;
    lastDraw = now;
    draw();
}

function onVisibility(): void {
    if (!document.hidden) dirty = true;
}

watch(
    () => [props.x, props.y, props.samples.length, props.circularity.coverage],
    () => {
        dirty = true;
    },
);

onMounted(() => {
    palette = readPalette();
    resize();
    observer = new ResizeObserver(() => resize());
    if (canvasEl.value) observer.observe(canvasEl.value);
    themeObserver = new MutationObserver(() => {
        palette = readPalette();
        dirty = true;
    });
    themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme'],
    });
    document.addEventListener('visibilitychange', onVisibility);
    raf = requestAnimationFrame(frame);
});

onUnmounted(() => {
    cancelAnimationFrame(raf);
    observer?.disconnect();
    observer = null;
    themeObserver?.disconnect();
    themeObserver = null;
    document.removeEventListener('visibilitychange', onVisibility);
});
</script>

<style scoped>
.sp {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
}
.sp__canvas-wrap {
    position: relative;
    width: 200px;
    height: 200px;
    max-width: 100%;
}
.sp__canvas {
    width: 200px;
    height: 200px;
    max-width: 100%;
    display: block;
}
.sp__legend {
    display: flex;
    gap: var(--sp-3);
    flex-wrap: wrap;
}
.sp__legend-item {
    display: inline-flex;
    align-items: baseline;
    gap: var(--sp-2);
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
.sp__legend-label {
    color: var(--color-text-3);
}
.sp__legend-value {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: var(--fs-sm);
    color: var(--color-text);
}
.sp__legend-item--success .sp__legend-value {
    color: var(--color-success);
}
.sp__legend-item--warning .sp__legend-value {
    color: var(--color-warning);
}
.sp__legend-item--danger .sp__legend-value {
    color: var(--color-danger);
}
</style>