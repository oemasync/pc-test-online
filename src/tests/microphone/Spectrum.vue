<template>
  <div class="spectrum">
    <canvas
      ref="waveCanvas"
      role="img"
      :aria-label="t('tests.microphone.waveformCanvas')"
      class="spectrum__canvas"
      width="320"
      height="80"
    />
    <canvas
      ref="freqCanvas"
      role="img"
      :aria-label="t('tests.microphone.spectrumCanvas')"
      class="spectrum__canvas"
      width="320"
      height="80"
    />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useReducedMotion } from '@/lib/useReducedMotion';

defineOptions({ name: 'SpectrumView' });

const { t } = useI18n();
const { reduced } = useReducedMotion();

const props = defineProps<{
    analyser: AnalyserNode | null;
}>();

const waveCanvas = ref<HTMLCanvasElement | null>(null);
const freqCanvas = ref<HTMLCanvasElement | null>(null);

let rafId = 0;
let lastDrawTime = 0;

function draw(now?: number): void {
    const time = now ?? performance.now();
    if (reduced.value && time - lastDrawTime < 250) {
        rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(draw) : 0;
        return;
    }
    if (reduced.value) lastDrawTime = time;
    const analyser = props.analyser;
    const wave = waveCanvas.value;
    const freq = freqCanvas.value;
    if (!analyser || !wave || !freq) {
        rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(draw) : 0;
        return;
    }
    const wctx = wave.getContext('2d');
    const fctx = freq.getContext('2d');
    if (!wctx || !fctx) {
        rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(draw) : 0;
        return;
    }

    const rootStyle = getComputedStyle(document.documentElement);
    const bg = rootStyle.getPropertyValue('--bg').trim() || rootStyle.getPropertyValue('--surface').trim();
    const accent = rootStyle.getPropertyValue('--color-accent').trim();

    const timeData = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(timeData);
    wctx.fillStyle = bg;
    wctx.fillRect(0, 0, wave.width, wave.height);
    wctx.strokeStyle = accent;
    wctx.beginPath();
    for (let i = 0; i < timeData.length; i += 1) {
        const x = (i / timeData.length) * wave.width;
        const sample = timeData[i];
        const y = (1 - (((sample ?? 0) + 1) / 2)) * wave.height;
        if (i === 0) wctx.moveTo(x, y);
        else wctx.lineTo(x, y);
    }
    wctx.stroke();

    const freqData = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(freqData);
    fctx.fillStyle = bg;
    fctx.fillRect(0, 0, freq.width, freq.height);
    const barWidth = freq.width / freqData.length;
    fctx.fillStyle = accent;
    for (let i = 0; i < freqData.length; i += 1) {
        const bin = freqData[i];
        const h = (((bin ?? 0) / 255) * freq.height);
        fctx.fillRect(i * barWidth, freq.height - h, barWidth - 1, h);
    }

    rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(draw) : 0;
}

onMounted(() => {
    rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(draw) : 0;
});

onBeforeUnmount(() => {
    if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
});
</script>

<style scoped>
.spectrum {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
}
.spectrum__canvas {
  width: 100%;
  max-width: 100%;
  height: 80px;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}
</style>
