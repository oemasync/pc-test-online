<template>
  <div class="cv">
    <svg
      v-if="mapping === 'standard'"
      class="cv__svg"
      viewBox="0 0 640 400"
      role="img"
      :aria-label="ariaLabel"
    >
      <!-- shell -->
      <path
        class="cv__shell"
        d="M170 62 C120 62 96 92 88 140 L66 262 C60 300 84 322 112 318 C136 314 150 296 162 272 L186 224 L454 224 L478 272 C490 296 504 314 528 318 C556 322 580 300 574 262 L552 140 C544 92 520 62 470 62 Z"
      />
      <!-- grips shading -->
      <path
        class="cv__grip"
        d="M112 318 C136 314 150 296 162 272 L186 224 L214 224 L196 286 C186 312 168 330 140 332 C126 332 116 326 112 318 Z"
      />
      <path
        class="cv__grip"
        d="M528 318 C504 314 490 296 478 272 L454 224 L426 224 L444 286 C454 312 472 330 500 332 C514 332 524 326 528 318 Z"
      />

      <!-- D-pad (buttons 12..15 up/down/left/right) -->
      <g class="cv__dpad">
        <rect
          class="cv__tile"
          :class="tileClass(12)"
          x="118"
          y="96"
          width="40"
          height="40"
          rx="8"
        />
        <rect
          class="cv__tile"
          :class="tileClass(13)"
          x="118"
          y="176"
          width="40"
          height="40"
          rx="8"
        />
        <rect
          class="cv__tile"
          :class="tileClass(14)"
          x="78"
          y="136"
          width="40"
          height="40"
          rx="8"
        />
        <rect
          class="cv__tile"
          :class="tileClass(15)"
          x="158"
          y="136"
          width="40"
          height="40"
          rx="8"
        />
        <path
          class="cv__glyph"
          d="M138 108 L148 108 L143 103 Z"
        />
        <path
          class="cv__glyph"
          d="M138 204 L148 204 L143 209 Z"
        />
        <path
          class="cv__glyph"
          d="M90 156 L90 146 L85 151 Z"
        />
        <path
          class="cv__glyph"
          d="M186 156 L186 146 L191 151 Z"
        />
      </g>

      <!-- face buttons 0..3 -->
      <g class="cv__face">
        <circle
          class="cv__tile cv__tile--round"
          :class="tileClass(3)"
          cx="512"
          cy="112"
          r="22"
        />
        <circle
          class="cv__tile cv__tile--round"
          :class="tileClass(0)"
          cx="472"
          cy="152"
          r="22"
        />
        <circle
          class="cv__tile cv__tile--round"
          :class="tileClass(1)"
          cx="552"
          cy="152"
          r="22"
        />
        <circle
          class="cv__tile cv__tile--round"
          :class="tileClass(2)"
          cx="512"
          cy="192"
          r="22"
        />
        <text
          class="cv__glyph cv__glyph--text"
          x="512"
          y="118"
        >Y</text>
        <text
          class="cv__glyph cv__glyph--text"
          x="472"
          y="158"
        >A</text>
        <text
          class="cv__glyph cv__glyph--text"
          x="552"
          y="158"
        >B</text>
        <text
          class="cv__glyph cv__glyph--text"
          x="512"
          y="198"
        >X</text>
      </g>

      <!-- bumpers 4/5 and triggers 6/7 -->
      <g class="cv__shoulders">
        <rect
          class="cv__tile cv__tile--bar"
          :class="tileClass(4)"
          x="150"
          y="40"
          width="120"
          height="18"
          rx="9"
        />
        <rect
          class="cv__tile cv__tile--bar"
          :class="tileClass(5)"
          x="370"
          y="40"
          width="120"
          height="18"
          rx="9"
        />
        <text
          class="cv__glyph cv__glyph--text cv__glyph--dim"
          x="210"
          y="53"
        >LB</text>
        <text
          class="cv__glyph cv__glyph--text cv__glyph--dim"
          x="430"
          y="53"
        >RB</text>

        <!-- analog triggers fill bottom-up -->
        <rect
          class="cv__trigger-track"
          x="60"
          y="70"
          width="16"
          height="120"
          rx="8"
        />
        <rect
          class="cv__trigger-fill"
          :class="{ 'cv__trigger-fill--tested': tested[6] }"
          x="60"
          :y="70 + 120 * (1 - value(6))"
          width="16"
          :height="120 * value(6)"
          rx="8"
        />
        <rect
          class="cv__trigger-track"
          x="564"
          y="70"
          width="16"
          height="120"
          rx="8"
        />
        <rect
          class="cv__trigger-fill"
          :class="{ 'cv__trigger-fill--tested': tested[7] }"
          x="564"
          :y="70 + 120 * (1 - value(7))"
          width="16"
          :height="120 * value(7)"
          rx="8"
        />
        <text
          class="cv__glyph cv__glyph--text cv__glyph--dim"
          x="52"
          y="206"
        >LT</text>
        <text
          class="cv__glyph cv__glyph--text cv__glyph--dim"
          x="556"
          y="206"
        >RT</text>
      </g>

      <!-- sticks: wells + caps (axes 0/1 left, 2/3 right) -->
      <g class="cv__stick">
        <circle
          class="cv__well"
          cx="236"
          cy="152"
          r="46"
        />
        <circle
          class="cv__cap"
          :class="{ 'cv__cap--tested': tested[10] }"
          :cx="236 + axis(0) * 26"
          :cy="152 + axis(1) * 26"
          r="30"
        />
        <circle
          class="cv__well"
          cx="404"
          cy="152"
          r="46"
        />
        <circle
          class="cv__cap"
          :class="{ 'cv__cap--tested': tested[11] }"
          :cx="404 + axis(2) * 26"
          :cy="152 + axis(3) * 26"
          r="30"
        />
      </g>

      <!-- menu / view / home / stick clicks -->
      <g class="cv__system">
        <rect
          class="cv__tile cv__tile--sm"
          :class="tileClass(8)"
          x="290"
          y="96"
          width="24"
          height="16"
          rx="5"
        />
        <rect
          class="cv__tile cv__tile--sm"
          :class="tileClass(9)"
          x="326"
          y="96"
          width="24"
          height="16"
          rx="5"
        />
        <circle
          class="cv__tile cv__tile--sm cv__tile--round"
          :class="tileClass(16)"
          cx="320"
          cy="150"
          r="13"
        />
        <circle
          class="cv__tile cv__tile--sm cv__tile--round"
          :class="tileClass(17)"
          cx="320"
          cy="196"
          r="13"
        />
      </g>
    </svg>

    <!-- non-standard mapping: raw grid of buttons + axis bars -->
    <div
      v-else
      class="cv__generic"
    >
      <p class="cv__generic-title">
        {{ t('tests.gamepad.genericTitle') }}
      </p>
      <p class="cv__generic-body">
        {{ t('tests.gamepad.genericBody') }}
      </p>
      <div
        class="cv__grid"
        role="group"
        :aria-label="ariaLabel"
      >
        <span
          v-for="(pressed, index) in buttons"
          :key="`b${index}`"
          class="cv__cell"
          :class="tileClass(index)"
        >
          <span class="cv__cell-index">{{ index }}</span>
          <Check
            v-if="tested[index]"
            :size="11"
            class="cv__cell-check"
            aria-hidden="true"
          />
        </span>
      </div>
      <div
        class="cv__axes"
        role="group"
        :aria-label="t('tests.gamepad.axes')"
      >
        <div
          v-for="(axisValue, index) in axes"
          :key="`a${index}`"
          class="cv__axis"
        >
          <span class="cv__axis-label">{{ t('tests.gamepad.axisIndex', { index }) }}</span>
          <span class="cv__axis-track">
            <span
              class="cv__axis-zero"
              aria-hidden="true"
            />
            <span
              class="cv__axis-fill"
              :style="axisStyle(axisValue)"
            />
          </span>
          <span class="cv__axis-value">{{ formatAxis(axisValue) }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Check } from 'lucide-vue-next';

const props = defineProps<{
    mapping: string;
    axes: readonly number[];
    buttons: readonly boolean[];
    values: readonly number[];
    tested: readonly boolean[];
}>();

const { t } = useI18n();

const buttons = computed(() => props.buttons);
const axes = computed(() => props.axes);

function value(index: number): number {
    const raw = props.values[index] ?? 0;
    if (!Number.isFinite(raw)) return 0;
    return Math.min(1, Math.max(0, raw));
}

function axis(index: number): number {
    const raw = props.axes[index] ?? 0;
    if (!Number.isFinite(raw)) return 0;
    return Math.min(1, Math.max(-1, raw));
}

function formatAxis(raw: number): string {
    if (!Number.isFinite(raw)) return '—';
    return raw.toFixed(2);
}

function axisStyle(raw: number): Record<string, string> {
    const v = Number.isFinite(raw) ? Math.min(1, Math.max(-1, raw)) : 0;
    if (v >= 0) return { left: '50%', width: `${v * 50}%` };
    return { left: `${50 + v * 50}%`, width: `${-v * 50}%` };
}

function tileClass(index: number): Record<string, boolean> {
    return {
        'cv__tile--active': Boolean(props.buttons[index]),
        'cv__tile--tested': Boolean(props.tested[index]) && !props.buttons[index],
    };
}

const testedCount = computed(() => props.tested.filter(Boolean).length);

const ariaLabel = computed(() =>
    props.mapping === 'standard'
        ? t('tests.gamepad.a11yVisual', {
              tested: testedCount.value,
              total: props.tested.length,
          })
        : t('tests.gamepad.genericTitle'),
);
</script>

<style scoped>
.cv {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
}
.cv__svg {
    width: 100%;
    max-width: 640px;
    height: auto;
    overflow: visible;
}

/* shell */
.cv__shell {
    fill: var(--color-surface-2);
    stroke: var(--color-border-strong);
    stroke-width: 2;
}
.cv__grip {
    fill: var(--color-surface-3);
    opacity: 0.7;
}

/* interactive tiles */
.cv__tile {
    fill: var(--color-surface-1);
    stroke: var(--color-border-strong);
    stroke-width: 1.5;
    transition: fill var(--dur-1) var(--ease-out), stroke var(--dur-1) var(--ease-out);
}
.cv__tile--round {
    stroke-width: 1.5;
}
.cv__tile--sm {
    stroke-width: 1.25;
}
.cv__tile--bar {
    stroke-width: 1.25;
}
.cv__tile--active,
.cv__tile--active:hover {
    fill: var(--color-accent);
    stroke: var(--color-accent);
    filter: drop-shadow(0 0 6px var(--color-accent-line));
}
.cv__tile--tested {
    fill: var(--color-accent-soft);
    stroke: var(--color-accent-line);
}

.cv__glyph {
    fill: var(--color-text-3);
    pointer-events: none;
}
.cv__glyph--text {
    font-family: var(--font-mono);
    font-size: 15px;
    font-weight: var(--fw-semibold);
    text-anchor: middle;
}
.cv__glyph--dim {
    font-size: 11px;
    fill: var(--color-text-4);
}
.cv__tile--active + .cv__glyph,
.cv__tile--active ~ .cv__glyph {
    fill: var(--color-on-accent);
}

/* triggers */
.cv__trigger-track {
    fill: var(--color-surface-4);
    stroke: var(--color-border-strong);
    stroke-width: 1;
}
.cv__trigger-fill {
    fill: var(--color-accent);
    transition: fill var(--dur-1) var(--ease-out);
}
.cv__trigger-fill--tested {
    fill: var(--color-accent-line);
}

/* sticks */
.cv__well {
    fill: var(--color-surface-4);
    stroke: var(--color-border-strong);
    stroke-width: 1.5;
}
.cv__cap {
    fill: var(--color-surface-3);
    stroke: var(--color-border-strong);
    stroke-width: 1.5;
    filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.35));
}
.cv__cap--tested {
    fill: var(--color-accent-soft);
    stroke: var(--color-accent-line);
}

/* generic mapping */
.cv__generic {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    width: 100%;
    max-width: 640px;
}
.cv__generic-title {
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
    color: var(--color-text);
}
.cv__generic-body {
    font-size: var(--fs-sm);
    color: var(--color-text-3);
    max-width: 60ch;
}
.cv__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(48px, 1fr));
    gap: var(--sp-2);
}
.cv__cell {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 1;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: var(--color-surface-1);
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
.cv__cell--active {
    background: var(--color-accent);
    border-color: var(--color-accent);
    color: var(--color-on-accent);
    box-shadow: 0 0 0 4px var(--color-accent-soft);
}
.cv__cell--tested {
    background: var(--color-accent-soft);
    border-color: var(--color-accent-line);
    color: var(--color-accent-text);
}
.cv__cell-check {
    position: absolute;
    top: 3px;
    right: 3px;
    color: var(--color-accent-text);
}
.cv__axes {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
}
.cv__axis {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr) 52px;
    align-items: center;
    gap: var(--sp-2);
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--color-text-3);
}
.cv__axis-track {
    position: relative;
    height: 8px;
    border-radius: var(--radius-pill);
    background: var(--color-surface-4);
    overflow: hidden;
}
.cv__axis-zero {
    position: absolute;
    left: 50%;
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--color-border-strong);
}
.cv__axis-fill {
    position: absolute;
    top: 0;
    bottom: 0;
    background: var(--color-accent);
}
.cv__axis-value {
    text-align: right;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-2);
}

@media (prefers-reduced-motion: reduce) {
    .cv__tile,
    .cv__trigger-fill {
        transition: none;
    }
}
</style>