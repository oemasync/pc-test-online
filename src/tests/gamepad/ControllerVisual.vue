<template>
  <div class="cv">
    <div
      v-if="mapping === 'standard'"
      class="cv__frame"
    >
      <svg
        class="cv__svg"
        viewBox="0 0 640 400"
        role="img"
        :aria-label="ariaLabel"
      >
        <!-- shell -->
        <path
          class="cv__shell"
          d="M320 56 C206 56 150 56 122 92 C100 120 92 168 84 224 L70 300 C66 330 88 348 114 342 C140 336 154 314 166 288 L192 236 L448 236 L474 288 C486 314 500 336 526 342 C552 348 574 330 570 300 L556 224 C548 168 540 120 518 92 C490 56 434 56 320 56 Z"
        />
        <!-- grips shading -->
        <path
          class="cv__grip"
          d="M114 342 C140 336 154 314 166 288 L192 236 L222 236 L204 296 C194 322 176 340 148 342 C134 342 120 344 114 342 Z"
        />
        <path
          class="cv__grip"
          d="M526 342 C500 336 486 314 474 288 L448 236 L418 236 L436 296 C446 322 464 340 492 342 C506 342 520 344 526 342 Z"
        />

        <!-- D-pad (buttons 12..15 up/down/left/right), lower-left -->
        <g class="cv__dpad">
          <rect
            class="cv__tile"
            :class="tileClass(12)"
            :x="padX"
            :y="padY"
            width="40"
            height="40"
            rx="8"
          />
          <rect
            class="cv__tile"
            :class="tileClass(13)"
            :x="padX"
            :y="padY + 80"
            width="40"
            height="40"
            rx="8"
          />
          <rect
            class="cv__tile"
            :class="tileClass(14)"
            :x="padX - 40"
            :y="padY + 40"
            width="40"
            height="40"
            rx="8"
          />
          <rect
            class="cv__tile"
            :class="tileClass(15)"
            :x="padX + 40"
            :y="padY + 40"
            width="40"
            height="40"
            rx="8"
          />
          <path
            v-for="arm in dpadArms"
            :key="arm"
            class="cv__glyph"
            :d="arm"
          />
        </g>

        <!-- face buttons 0..3: index, letter and position all come from FACE_BUTTONS -->
        <g class="cv__face">
          <g
            v-for="button in faceButtons"
            :key="button.index"
          >
            <circle
              class="cv__tile cv__tile--round"
              :class="tileClass(button.index)"
              :cx="faceCentre(button.position).cx"
              :cy="faceCentre(button.position).cy"
              r="22"
            />
            <text
              class="cv__glyph cv__glyph--text"
              :x="faceCentre(button.position).cx"
              :y="faceCentre(button.position).cy + 6"
            >{{ button.label }}</text>
          </g>
        </g>

        <!-- bumpers 4/5 above, analog triggers 6/7 at the outer edges -->
        <g class="cv__shoulders">
          <rect
            class="cv__tile cv__tile--bar"
            :class="tileClass(4)"
            :x="shoulder(4).x"
            :y="shoulder(4).y"
            :width="shoulder(4).w"
            :height="shoulder(4).h"
            rx="9"
          />
          <rect
            class="cv__tile cv__tile--bar"
            :class="tileClass(5)"
            :x="shoulder(5).x"
            :y="shoulder(5).y"
            :width="shoulder(5).w"
            :height="shoulder(5).h"
            rx="9"
          />

          <!-- analog triggers fill bottom-up -->
          <rect
            class="cv__trigger-track"
            :x="triggerTrack(6).x"
            :y="triggerTrack(6).y"
            :width="triggerTrack(6).w"
            :height="triggerTrack(6).h"
            rx="8"
          />
          <rect
            class="cv__trigger-fill"
            :class="{ 'cv__trigger-fill--tested': tested[6] }"
            :x="triggerTrack(6).x"
            :y="triggerTrack(6).y + triggerTrack(6).h * (1 - value(6))"
            :width="triggerTrack(6).w"
            :height="triggerTrack(6).h * value(6)"
            rx="8"
          />
          <rect
            class="cv__trigger-track"
            :x="triggerTrack(7).x"
            :y="triggerTrack(7).y"
            :width="triggerTrack(7).w"
            :height="triggerTrack(7).h"
            rx="8"
          />
          <rect
            class="cv__trigger-fill"
            :class="{ 'cv__trigger-fill--tested': tested[7] }"
            :x="triggerTrack(7).x"
            :y="triggerTrack(7).y + triggerTrack(7).h * (1 - value(7))"
            :width="triggerTrack(7).w"
            :height="triggerTrack(7).h * value(7)"
            rx="8"
          />
        </g>

        <!-- sticks: wells + caps (axes 0/1 left, 2/3 right) -->
        <g class="cv__stick">
          <circle
            class="cv__well"
            :cx="stickWell(10).cx"
            :cy="stickWell(10).cy"
            :r="stickWell(10).r"
          />
          <circle
            class="cv__cap"
            :class="{ 'cv__cap--tested': tested[10] }"
            :cx="stickWell(10).cx + axis(0) * 24"
            :cy="stickWell(10).cy + axis(1) * 24"
            :r="stickWell(10).r * 0.65"
          />
          <circle
            class="cv__well"
            :cx="stickWell(11).cx"
            :cy="stickWell(11).cy"
            :r="stickWell(11).r"
          />
          <circle
            class="cv__cap"
            :class="{ 'cv__cap--tested': tested[11] }"
            :cx="stickWell(11).cx + axis(2) * 24"
            :cy="stickWell(11).cy + axis(3) * 24"
            :r="stickWell(11).r * 0.65"
          />
        </g>

        <!-- menu / view / home / stick clicks -->
        <g class="cv__system">
          <rect
            class="cv__tile cv__tile--sm"
            :class="tileClass(8)"
            :x="systemBox('view').x"
            :y="systemBox('view').y"
            :width="systemBox('view').w"
            :height="systemBox('view').h"
            rx="5"
          />
          <rect
            class="cv__tile cv__tile--sm"
            :class="tileClass(9)"
            :x="systemBox('menu').x"
            :y="systemBox('menu').y"
            :width="systemBox('menu').w"
            :height="systemBox('menu').h"
            rx="5"
          />
          <circle
            class="cv__tile cv__tile--sm cv__tile--round"
            :class="tileClass(16)"
            :cx="systemBox('guide').cx"
            :cy="systemBox('guide').cy"
            r="13"
          />
          <circle
            class="cv__tile cv__tile--sm cv__tile--round"
            :class="tileClass(17)"
            :cx="stickClick.cx"
            :cy="stickClick.cy"
            r="13"
          >
            <title>{{ t('tests.gamepad.stickClick') }}</title>
          </circle>
        </g>
      </svg>
      <!-- Labels are HTML, not SVG text: a <span> inside <svg> does not render
           at all (measured 0px wide), and SVG <text> shrinks with the viewBox
           to ~6px on a phone. This overlay keeps a real 12px at every width. -->
      <div class="cv__labels">
        <span
          class="cv__label cv__label--bumper"
          :style="labelStyle(shoulder(4))"
        >LB</span>
        <span
          class="cv__label cv__label--bumper"
          :style="labelStyle(shoulder(5))"
        >RB</span>
        <span
          class="cv__label cv__label--trigger"
          :style="labelStyle(triggerTrack(6))"
        >LT</span>
        <span
          class="cv__label cv__label--trigger"
          :style="labelStyle(triggerTrack(7))"
        >RT</span>
      </div>
    </div>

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
import {
    CONTROLLER_LAYOUT,
    FACE_BUTTONS,
    FACE_CENTRES,
    faceButtonAt,
} from './logic';
import type { FaceCentre, FacePosition } from './logic';

const props = defineProps<{
    mapping: string;
    axes: readonly number[];
    buttons: readonly boolean[];
    values: readonly number[];
    tested: readonly boolean[];
}>();

const { t } = useI18n();

/* Button 17 is the right stick click. It lives inside the shell, to the
   right of the well, and carries its own accessible name. */
const stickClick = CONTROLLER_LAYOUT.stickR;

const buttons = computed(() => props.buttons);
const axes = computed(() => props.axes);

/* Face buttons and their centres come from the shared table, so the drawn
   position and the printed letter can never disagree. */
const faceButtons = FACE_BUTTONS;
function faceCentre(position: FacePosition): FaceCentre {
    return FACE_CENTRES[position];
}

const padX = CONTROLLER_LAYOUT.dpad.x;
const padY = CONTROLLER_LAYOUT.dpad.y;

/* All four D-pad arms carry an arrow; a glyph on two arms only read as a
   rendering slip. */
const dpadArms = [
    `M${padX + 20} ${padY + 12} l10 0 l-5 -5 Z`,
    `M${padX + 20} ${padY + 108} l10 0 l-5 5 Z`,
    `M${padX + 12} ${padY + 60} l0 -10 l-5 5 Z`,
    `M${padX + 108} ${padY + 60} l0 -10 l5 5 Z`,
];

/* Layout accessors: the renderer reads geometry from CONTROLLER_LAYOUT so the
   drawn groups stay in the Xbox arrangement with clearance between them. */
function shoulder(index: number) {
    const box = index === 4 ? CONTROLLER_LAYOUT.leftBumper : CONTROLLER_LAYOUT.rightBumper;
    return { x: box.x, y: box.y, w: box.w, h: box.h };
}

function triggerTrack(index: number) {
    const box = index === 6 ? CONTROLLER_LAYOUT.leftTrigger : CONTROLLER_LAYOUT.rightTrigger;
    return { x: box.x, y: box.y, w: box.w, h: box.h };
}

function stickWell(index: number) {
    const box = index === 10 ? CONTROLLER_LAYOUT.leftStick : CONTROLLER_LAYOUT.rightStick;
    return { cx: box.cx, cy: box.cy, r: box.r };
}

type SystemKey = 'view' | 'menu' | 'guide';

function systemBox(key: SystemKey): { x: number; y: number; w: number; h: number; cx: number; cy: number } {
    if (key === 'view' || key === 'menu') {
        const box = CONTROLLER_LAYOUT[key];
        return { x: box.x, y: box.y, w: box.w, h: box.h, cx: box.x + box.w / 2, cy: box.y + box.h / 2 };
    }
    const box = CONTROLLER_LAYOUT.guide;
    return { x: box.cx - box.r, y: box.cy - box.r, w: box.r * 2, h: box.r * 2, cx: box.cx, cy: box.cy };
}

/* Labels sit ABOVE their element, never on it: a label centred on a bumper
   bar rendered white-on-white, and the RT label touched the Y button. The
   offset is in CSS pixels, so the 4px gap holds at every rendered width. */
function labelStyle(box: { x: number; y: number; w: number; h: number }): Record<string, string> {
    return {
        left: `${((box.x + box.w / 2) / 640) * 100}%`,
        top: `${(box.y / 400) * 100}%`,
        transform: 'translate(-50%, -100%) translateY(-4px)',
    };
}

/* Keep the lookup referenced so the index -> position rule is checkable. */
void faceButtonAt;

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
    display: block;
}

/* HTML label overlays: the SVG scales its viewBox down on a phone, so any
   text inside it shrinks with it. These keep a real 12px at every width. */
.cv__frame {
    position: relative;
    width: 100%;
    max-width: 640px;
}
.cv__labels {
    position: absolute;
    inset: 0;
    pointer-events: none;
}
.cv__label {
    position: absolute;
    font-family: var(--font-mono);
    font-size: 12px;
    line-height: 1;
    font-weight: var(--fw-semibold);
    color: var(--color-text-2);
    pointer-events: none;
    white-space: nowrap;
}
.cv__label--bumper {
    font-size: 12px;
}
.cv__label--trigger {
    font-size: 12px;
}

/* shell: one clean silhouette, same fill and stroke on both grips */
.cv__shell {
    fill: var(--color-surface-2);
    stroke: var(--color-border-strong);
    stroke-width: 2;
}
.cv__grip {
    fill: var(--color-surface-2);
    stroke: none;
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
    filter: drop-shadow(var(--shadow-1));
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