<template>
  <div class="scope">
    <canvas
      ref="canvasRef"
      class="scope__canvas"
      role="img"
      :aria-label="canvasLabel"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { heatColor, logFrequencyBinIndex, logFrequencyToBin, risingZeroCrossing } from './logic';

defineOptions({ name: 'MicScope' });

type Mode = 'spectrogram' | 'spectrum' | 'waveform';

const props = defineProps<{
    analyser: AnalyserNode | null;
    mode: Mode;
    sampleRate: number;
}>();

const { t } = useI18n();
const { reduced } = useReducedMotion();

const canvasRef = ref<HTMLCanvasElement | null>(null);

/** Frame budget: 60 fps normally, 4 fps when reduced motion is requested. */
const FRAME_MS = 1000 / 60;
const REDUCED_FRAME_MS = 250;
/** Spectrogram rows are logarithmic from 50 Hz to 16 kHz. */
const F_MIN_HZ = 50;
const F_MAX_HZ = 16_000;
/** Colour ramp: background -> data-2 -> data-3 -> text. */
const RAMP: Array<[number, number, number]> = [
    [9, 9, 11],
    [161, 161, 170],
    [113, 113, 122],
    [250, 250, 250],
];

let rafId = 0;
let lastDraw = 0;
let resizeObserver: ResizeObserver | null = null;
let themeObserver: MutationObserver | null = null;
let backdrop: HTMLCanvasElement | null = null;
let timeData = new Float32Array(0);
let freqData = new Uint8Array(0);
let lastColumnAt = 0;
let colours: string[] = [];
let gridColour = 'rgb(39, 39, 42)';
let bgColour = 'rgb(9, 9, 11)';
let lineColour = 'rgb(250, 250, 250)';

const canvasLabel = computed(() => {
    switch (props.mode) {
        case 'spectrogram':
            return t('tests.microphone.spectrogramCanvas');
        case 'spectrum':
            return t('tests.microphone.spectrumCanvas');
        default:
            return t('tests.microphone.waveformCanvas');
    }
});

function tokenColor(style: CSSStyleDeclaration, name: string, fallback: [number, number, number]): [number, number, number] {
    const raw = style.getPropertyValue(name).trim();
    const match = /^#([0-9a-f]{6})$/i.exec(raw);
    const hex = match?.[1];
    if (hex) {
        return [
            Number.parseInt(hex.slice(0, 2), 16),
            Number.parseInt(hex.slice(2, 4), 16),
            Number.parseInt(hex.slice(4, 6), 16),
        ];
    }
    return fallback;
}

function readColors(): void {
    const style = getComputedStyle(document.documentElement);
    const bg = tokenColor(style, '--color-bg', [9, 9, 11]);
    const data2 = tokenColor(style, '--color-data-2', [161, 161, 170]);
    const data3 = tokenColor(style, '--color-data-3', [113, 113, 122]);
    const white = tokenColor(style, '--color-text', [250, 250, 250]);
    const border = tokenColor(style, '--color-border', [39, 39, 42]);
    RAMP.splice(0, RAMP.length, bg, data2, data3, white);
    colours = Array.from({ length: 256 }, (_, i) => heatColor(i / 255, RAMP));
    gridColour = `rgb(${border[0]}, ${border[1]}, ${border[2]})`;
    bgColour = `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})`;
    lineColour = `rgb(${data3[0]}, ${data3[1]}, ${data3[2]})`;
}

function syncSize(): void {
    const canvas = canvasRef.value;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssWidth = canvas.clientWidth || 640;
    const cssHeight = canvas.clientHeight || 190;
    const width = Math.max(1, Math.round(cssWidth * dpr));
    const height = Math.max(1, Math.round(cssHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        backdrop = null;
    }
}

function ensureBuffers(analyser: AnalyserNode): void {
    if (timeData.length !== analyser.fftSize) timeData = new Float32Array(analyser.fftSize);
    if (freqData.length !== analyser.frequencyBinCount) {
        freqData = new Uint8Array(analyser.frequencyBinCount);
    }
}

function drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const bins = freqData.length;
    if (bins === 0) return;
    const rate = props.sampleRate > 0 ? props.sampleRate : 48_000;
    ctx.strokeStyle = gridColour;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const hz of [100, 1000, 10_000]) {
        const bin = logFrequencyToBin(hz, bins, rate);
        if (bin < 0) continue;
        const y = Math.round((1 - bin / bins) * h) + 0.5;
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
    }
    ctx.stroke();
}

function drawSpectrogram(ctx: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    const interval = 1000 / 12;
    if (!backdrop || backdrop.width !== w || backdrop.height !== h) {
        backdrop = document.createElement('canvas');
        backdrop.width = w;
        backdrop.height = h;
        const fresh = backdrop.getContext('2d');
        if (fresh) {
            fresh.fillStyle = colours[0] ?? bgColour;
            fresh.fillRect(0, 0, w, h);
        }
        lastColumnAt = 0;
    }
    const bctx = backdrop.getContext('2d');
    if (!bctx) return;
    if (now - lastColumnAt >= interval) {
        lastColumnAt = now;
        const columnWidth = Math.max(1, Math.round(w / 240));
        // Scrolling waterfall: shift the whole buffer left by one column, then
        // paint the newest column at the RIGHT edge. Before the buffer fills,
        // the left side stays empty background.
        bctx.drawImage(backdrop, -columnWidth, 0);
        const x = Math.max(0, w - columnWidth);
        const bins = freqData.length;
        const rate = props.sampleRate > 0 ? props.sampleRate : 48_000;
        for (let row = 0; row < h; row += 1) {
            const ratio = 1 - row / h;
            const hz = F_MIN_HZ * Math.pow(F_MAX_HZ / F_MIN_HZ, ratio);
            const bin = logFrequencyBinIndex(hz, bins, rate);
            const magnitude = bin < 0 ? 0 : (freqData[bin] ?? 0) / 255;
            const colour = colours[Math.min(255, Math.round(magnitude * 255))] ?? colours[0] ?? bgColour;
            bctx.fillStyle = colour;
            bctx.fillRect(x, row, columnWidth, 1);
        }
    }
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(backdrop, 0, 0);
}

function drawSpectrum(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.clearRect(0, 0, w, h);
    const bins = freqData.length;
    if (bins === 0) return;
    const rate = props.sampleRate > 0 ? props.sampleRate : 48_000;
    const bars = Math.max(24, Math.min(96, Math.round(w / 12)));
    const barWidth = w / bars;
    for (let i = 0; i < bars; i += 1) {
        const ratio = bars === 1 ? 0 : i / (bars - 1);
        const hz = F_MIN_HZ * Math.pow(F_MAX_HZ / F_MIN_HZ, ratio);
        const bin = logFrequencyBinIndex(hz, bins, rate);
        const magnitude = bin < 0 ? 0 : (freqData[bin] ?? 0) / 255;
        // Perceptual falloff so one loud band does not dominate the row.
        const shaped = Math.pow(magnitude, 0.72);
        const barHeight = Math.max(1, shaped * h * 0.94);
        ctx.fillStyle = colours[Math.min(255, Math.round(70 + shaped * 185))] ?? colours[0] ?? bgColour;
        ctx.fillRect(i * barWidth, h - barHeight, Math.max(1, barWidth - 2), barHeight);
    }
}

function drawWaveform(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.clearRect(0, 0, w, h);
    const mid = h / 2;
    ctx.strokeStyle = gridColour;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(mid) + 0.5);
    ctx.lineTo(w, Math.round(mid) + 0.5);
    ctx.stroke();

    if (timeData.length === 0) return;
    // Trigger on the rising zero crossing so the trace stands still.
    const start = risingZeroCrossing(timeData);
    const from = start >= 0 ? start : 0;
    const span = Math.max(1, timeData.length - from);
    ctx.strokeStyle = colours[170] ?? lineColour;
    ctx.lineWidth = Math.max(1, Math.round((window.devicePixelRatio || 1) * 1.5));
    ctx.beginPath();
    for (let x = 0; x < w; x += 1) {
        const index = from + Math.floor((x / w) * span);
        const sample = timeData[Math.min(timeData.length - 1, index)] ?? 0;
        const y = mid - sample * mid * 0.92;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.stroke();
}

function frame(now: number): void {
    rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(frame) : 0;
    const budget = reduced.value ? REDUCED_FRAME_MS : FRAME_MS;
    if (now - lastDraw < budget) return;
    lastDraw = now;
    if (document.hidden) return;

    const canvas = canvasRef.value;
    const analyser = props.analyser;
    if (!canvas || !analyser) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ensureBuffers(analyser);
    analyser.getFloatTimeDomainData(timeData);
    analyser.getByteFrequencyData(freqData);
    syncSize();
    const w = canvas.width;
    const h = canvas.height;
    if (w <= 1 || h <= 1) return;

    switch (props.mode) {
        case 'spectrogram':
            drawSpectrogram(ctx, w, h, now);
            break;
        case 'spectrum':
            drawSpectrum(ctx, w, h);
            break;
        default:
            drawWaveform(ctx, w, h);
            break;
    }
    if (props.mode !== 'waveform') drawGrid(ctx, w, h);
}

watch(
    () => props.mode,
    () => {
        backdrop = null;
        lastDraw = 0;
    },
);

onMounted(() => {
    readColors();
    const canvas = canvasRef.value;
    if (canvas && typeof ResizeObserver === 'function') {
        resizeObserver = new ResizeObserver(() => {
            syncSize();
            lastDraw = 0;
        });
        resizeObserver.observe(canvas);
    }
    if (typeof MutationObserver === 'function') {
        themeObserver = new MutationObserver(() => {
            readColors();
            lastDraw = 0;
        });
        themeObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['data-theme'],
        });
    }
    rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(frame) : 0;
});

onBeforeUnmount(() => {
    if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
    rafId = 0;
    resizeObserver?.disconnect();
    resizeObserver = null;
    themeObserver?.disconnect();
    themeObserver = null;
    backdrop = null;
});
</script>

<style scoped>
.scope {
    position: relative;
    width: 100%;
}
.scope__canvas {
    display: block;
    width: 100%;
    height: 190px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: transparent;
}
</style>