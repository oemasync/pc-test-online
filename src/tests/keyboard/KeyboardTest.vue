<template>
  <TestLayout
    :test-id="id"
    :title="t('tests.keyboard.title')"
    :details="details"
    :metrics="metrics"
    :can-pass="m.tested > 0"
  >
    <template #instructions>
      {{ t('tests.keyboard.instructions') }}
    </template>

    <template #visual>
      <div
        ref="area"
        class="kb-test"
        tabindex="0"
        role="application"
        :aria-label="t('tests.keyboard.a11y.keyboardLabel', { tested: m.tested, total: m.total })"
        :data-ready="ready"
        data-testid="keyboard-surface"
        @keydown="onKeyDown"
        @keyup="onKeyUp"
      >
        <div class="mod-tabs">
          <KitTabs
            v-model="tab"
            :tabs="tabs"
            :label="t('tests.keyboard.title')"
          >
            <template #panel="{ active }">
              <div
                v-if="active === 'keys'"
                class="kb-scroll"
                :class="{
                  'kb-scroll--fade-left': kbFade.left,
                  'kb-scroll--fade-right': kbFade.right,
                }"
                tabindex="0"
                role="group"
                :aria-label="t('tests.keyboard.a11y.scrollLabel')"
                data-testid="keyboard-scroll"
                @scroll.passive="updateKbFade"
              >
                <KeyboardBoard
                  :layout="layout"
                  :pressed="state.pressed"
                  :tested="state.tested"
                  :label="boardAriaLabel"
                />
              </div>
              <KeyboardRollover
                v-else
                :combos="combos"
                :held="state.pressed"
                :key-label="keyLabel"
                :best-held="rollBest.held"
                :best-total="rollBest.total"
                :has-result="rollBest.total > 0"
              />
            </template>
          </KitTabs>
        </div>
        <p
          class="kb-scroll__hint"
          aria-hidden="true"
        >
          {{ t('tests.keyboard.scrollHint') }}
        </p>
      </div>
    </template>

    <template #controls>
      <KitSegmented
        v-model="preset"
        :options="presetOptions"
        :label="t('tests.keyboard.layoutPreset')"
        size="sm"
      />
      <KitSegmented
        v-model="physical"
        :options="physicalOptions"
        :label="t('tests.keyboard.layoutPreset')"
        size="sm"
      />
      <span
        v-if="layoutMapReady"
        class="kb-test__detected chip"
      >
        {{ t('tests.keyboard.detectedLayout') }}: {{ detectedLabel }}
      </span>
    </template>

    <template #aside>
      <KitCallout
        tone="info"
        :title="t('tests.keyboard.focusHint')"
      >
        {{ escArmed ? t('tests.keyboard.focusArmed') : t('tests.keyboard.a11y.surfaceHint') }}
      </KitCallout>
      <KitCallout tone="neutral">
        {{ t('tests.keyboard.osReservedNote') }}
      </KitCallout>
      <KeyboardEventLog
        :events="state.recentEvents"
        @clear="onClearLog"
      />
      <div
        v-if="state.extra.size"
        class="kb-test__extra"
      >
        <h3 class="kb-test__extra-title">
          {{ t('tests.keyboard.extraKeys') }}
        </h3>
        <div class="kb-test__extra-chips">
          <span
            v-for="code in extraCodes"
            :key="code"
            class="chip"
            :data-testid="`extra-${code}`"
          >{{ code }}</span>
        </div>
      </div>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Metric } from '@/core/types'
import { suggest } from '@/core/results'
import TestLayout from '@/ui/TestLayout.vue'
import KitTabs from '@/ui/kit/KitTabs.vue'
import KitSegmented from '@/ui/kit/KitSegmented.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import KeyboardBoard from './KeyboardBoard.vue'
import KeyboardRollover from './KeyboardRollover.vue'
import KeyboardEventLog from './KeyboardEventLog.vue'
import {
  applyLayoutMap,
  buildLayout,
  keyCount,
  LAYOUT_PRESETS,
  presetLabel,
  readLayoutMap,
  ROLLOVER_COMBOS,
  type LayoutPreset,
  type PhysicalLayout,
} from './layout'
import {
  clearEvents,
  computeMetrics,
  createKeyboardState,
  pressKey,
  releaseKey,
  shouldPreventDefault,
  stepEscape,
  type EscapeState,
} from './logic'

const id = 'keyboard'
const { t } = useI18n()

const PRESET_KEY = 'pc-test-online:keyboard:preset'
const PHYS_KEY = 'pc-test-online:keyboard:physical'

function readStored(key: string, allowed: readonly string[], fallback: string): string {
  try {
    const v = localStorage.getItem(key)
    if (v && allowed.includes(v)) return v
  } catch {
    /* storage unavailable */
  }
  return fallback
}

const preset = ref<LayoutPreset>(
  readStored(PRESET_KEY, LAYOUT_PRESETS, 'full') as LayoutPreset,
)
const physical = ref<PhysicalLayout>(
  readStored(PHYS_KEY, ['ansi', 'iso'], 'ansi') as PhysicalLayout,
)
const tab = ref<'keys' | 'rollover'>('keys')
const layoutMap = ref<Record<string, string>>({})
const layoutMapReady = ref(false)

const baseLayout = computed(() => buildLayout(preset.value, physical.value))
const layout = computed(() => applyLayoutMap(baseLayout.value, layoutMap.value))
const layoutCodes = computed(() => new Set(layout.value.keys.map((k) => k.code)))

const state = ref(createKeyboardState())
const ready = ref(false)
const escState = ref<EscapeState>('idle')
const escArmed = ref(false)
let escArmedAt: number | null = null

const m = computed(() => computeMetrics(state.value, layout.value))
const combos = ROLLOVER_COMBOS

const rollBest = ref({ held: 0, total: 0 })

/** Set on unmount: an in-flight readLayoutMap() must not write state after it. */
let disposed = false

const extraCodes = computed(() => Array.from(state.value.extra).sort())

const boardAriaLabel = computed(() =>
  t('tests.keyboard.a11y.keyboardLabel', { tested: m.value.tested, total: m.value.total }),
)

const tabs = computed(() => [
  { value: 'keys', label: t('tests.keyboard.tabs.keys') },
  { value: 'rollover', label: t('tests.keyboard.tabs.rollover') },
])

const presetOptions = computed(() =>
  LAYOUT_PRESETS.map((p) => ({ value: p, label: presetLabel(p) })),
)
const physicalOptions = computed(() => [
  { value: 'ansi', label: t('tests.keyboard.layoutAnsi') },
  { value: 'iso', label: t('tests.keyboard.layoutIso') },
])

const detectedLabel = computed(() =>
  layoutMapReady.value && Object.keys(layoutMap.value).length
    ? t('tests.keyboard.detectedLayout')
    : t('tests.keyboard.detectedLayoutNone'),
)

const metrics = computed<Metric[]>(() => {
  const mm = m.value
  // Coverage is progress, not a verdict: neutral until the pass threshold.
  const coverageTone = mm.coverage >= 95 ? 'success' : 'neutral'
  return [
    {
      key: 'keysTested',
      labelKey: 'tests.keyboard.metrics.keysTested',
      value: `${mm.tested} / ${mm.total}`,
    },
    {
      key: 'coverage',
      labelKey: 'tests.keyboard.metrics.coverage',
      value: Math.round(mm.coverage),
      unit: '%',
      tone: coverageTone,
    },
    {
      key: 'maxRollover',
      labelKey: 'tests.keyboard.metrics.maxRollover',
      value: mm.maxRollover,
      hintKey: undefined,
    },
    {
      key: 'avgPressMs',
      labelKey: 'tests.keyboard.metrics.avgPressMs',
      // No unit when unknown: TestLayout then shows a bare em dash.
      value: mm.avgPressMs === null ? null : Math.round(mm.avgPressMs),
      unit: mm.avgPressMs === null ? undefined : 'ms',
    },
    {
      key: 'fastestRepeatMs',
      labelKey: 'tests.keyboard.metrics.fastestRepeatMs',
      value: mm.fastestRepeatMs === null ? null : Math.round(mm.fastestRepeatMs),
      unit: mm.fastestRepeatMs === null ? undefined : 'ms',
      tone: mm.fastestRepeatMs === null ? 'neutral' : mm.chatter ? 'danger' : 'success',
    },
    {
      key: 'chatter',
      labelKey: 'tests.keyboard.metrics.chatter',
      // P2: no key pressed yet — a dash, not a "No" that reads as a verdict.
      value: mm.tested > 0 ? mm.chatter : null,
      tone: mm.tested === 0 ? 'neutral' : mm.chatter ? 'danger' : 'success',
    },
  ]
})

const details = computed(() => ({
  keysTested: m.value.tested,
  totalKeys: m.value.total,
  coveragePct: Math.round(m.value.coverage),
  maxRollover: m.value.maxRollover,
  avgPressMs: m.value.avgPressMs === null ? 0 : Math.round(m.value.avgPressMs),
  fastestRepeatMs: m.value.fastestRepeatMs === null ? 0 : Math.round(m.value.fastestRepeatMs),
  chatterSuspect: m.value.chatter,
  extraKeys: m.value.extraCount,
  preset: preset.value,
  physical: physical.value,
  rolloverHeld: rollBest.value.held,
  rolloverTotal: rollBest.value.total,
}))


function keyLabel(code: string): string {
  for (const k of layout.value.keys) if (k.code === code) return k.display ?? k.label
  return code
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.code === 'Escape') {
    const res = stepEscape(escState.value, e.timeStamp, escArmedAt)
    escState.value = res.state
    escArmedAt = res.armedAt
    escArmed.value = res.state === 'armed'
    if (res.escaped) {
      escArmed.value = false
      document.querySelector<HTMLElement>('[data-testid="pass-button"]')?.focus()
    }
    return
  }
  if (shouldPreventDefault(e.code)) e.preventDefault()
  state.value = pressKey(
    state.value,
    e.code,
    e.key,
    e.timeStamp,
    layoutCodes.value,
  )
}

function onKeyUp(e: KeyboardEvent): void {
  state.value = releaseKey(state.value, e.code, e.key, e.timeStamp)
}

function onClearLog(): void {
  state.value = clearEvents(state.value)
}

// Track the best rollover result: the largest simultaneous hold of any combo.
watch(
  () => state.value.pressed,
  (held) => {
    let best = { held: 0, total: 0 }
    for (const combo of combos) {
      const done = combo.codes.filter((c) => held.has(c)).length
      if (done > 0 && (best.total === 0 || done / combo.codes.length > best.held / best.total)) {
        best = { held: done, total: combo.codes.length }
      }
    }
    if (best.total > 0 && (best.held > rollBest.value.held || rollBest.value.total === 0)) {
      rollBest.value = best
    }
  },
  { deep: true },
)

// Suggestions: only once there is real evidence.
watch(
  [m],
  ([mm]) => {
    if (mm.tested === 0) {
      suggest(id, null)
      return
    }
    if (mm.chatter) {
      suggest(id, {
        verdict: 'fail',
        reasonKey: 'tests.keyboard.suggest.chatter',
        params: { ms: Math.round(mm.fastestRepeatMs ?? 0) },
      })
      return
    }
    // The suggestion is about coverage; the Pass button is not gated on it
    // (e2e/guided.spec.ts passes a module without touching it).
    if (mm.coverage >= 95) {
      suggest(id, {
        verdict: 'pass',
        reasonKey: 'tests.keyboard.suggest.allKeys',
        params: { total: mm.total },
      })
      return
    }
    suggest(id, null)
  },
  { deep: true },
)

watch(preset, (v) => {
  try {
    localStorage.setItem(PRESET_KEY, v)
  } catch {
    /* ignore */
  }
})
watch(physical, (v) => {
  try {
    localStorage.setItem(PHYS_KEY, v)
  } catch {
    /* ignore */
  }
})

onMounted(async () => {
  window.addEventListener('keydown', onWindowKeyDown)
  window.addEventListener('keyup', onWindowKeyUp)
  // Readiness marker: the window listeners are attached, so a key typed now is
  // seen. e2e waits on this instead of guessing a delay.
  ready.value = true
  const map = await readLayoutMap()
  // The user may have left /test/keyboard while getLayoutMap() was pending.
  if (disposed) return
  layoutMap.value = map
  layoutMapReady.value = true
  void nextTick(updateKbFade)
})

/** The surface listens on itself; these window listeners keep keys that land
 *  outside the board (e.g. after a click on a control) from being lost. */
function onWindowKeyDown(e: KeyboardEvent): void {
  const el = area.value
  if (!el) return
  const target = e.target as Node | null
  if (target && el.contains(target)) return
  if (shouldPreventDefault(e.code)) return
  state.value = pressKey(state.value, e.code, e.key, e.timeStamp, layoutCodes.value)
}
function onWindowKeyUp(e: KeyboardEvent): void {
  state.value = releaseKey(state.value, e.code, e.key, e.timeStamp)
}

const area = ref<HTMLElement | null>(null)

// P2: the board scrolls sideways on a phone; fade each edge only while there
// is content to scroll toward on that side.
const kbFade = ref({ left: false, right: false })

function updateKbFade(): void {
  const el = document.querySelector<HTMLElement>('[data-testid="keyboard-scroll"]')
  if (!el) {
    kbFade.value = { left: false, right: false }
    return
  }
  const max = el.scrollWidth - el.clientWidth
  kbFade.value = {
    left: el.scrollLeft > 1,
    right: max > 1 && el.scrollLeft < max - 1,
  }
}

onUnmounted(() => {
  disposed = true
  window.removeEventListener('keydown', onWindowKeyDown)
  window.removeEventListener('keyup', onWindowKeyUp)
  suggest(id, null)
})

// Expose the count for tests that want the raw number.
void keyCount
</script>

<style scoped>
.mod-tabs {
  /* KitTabs' list is fit-content; let it shrink and scroll instead of
     pushing the page wider than the viewport on a phone. */
  min-width: 0;
  max-width: 100%;
}
.mod-tabs > * {
  min-width: 0;
  max-width: 100%;
}
.kb-test {
  outline: none;
  border-radius: var(--radius-md);
  min-width: 0;
}
.kb-test:focus-visible {
  box-shadow: var(--focus-ring);
}
.kb-scroll__hint {
  display: none;
}
.kb-test__detected {
  margin-left: auto;
}
/* Phone: the board keeps 1u = 28px and scrolls sideways; say so, and let the
   detected-layout chip wrap inside its row instead of running under the dock. */
@media (max-width: 639px) {
  .kb-scroll {
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: thin;
    /* P2: each edge fades only while there is board to scroll toward on that
       side, so the left fade never covers Esc/Caps/Shift/Ctrl at rest. */
  }
  .kb-scroll--fade-left {
    mask-image: linear-gradient(to right, transparent 0, #000 14px);
  }
  .kb-scroll--fade-right {
    mask-image: linear-gradient(to left, transparent 0, #000 14px);
  }
  .kb-scroll--fade-left.kb-scroll--fade-right {
    mask-image: linear-gradient(
      to right,
      transparent 0,
      #000 14px,
      #000 calc(100% - 14px),
      transparent 100%
    );
  }
  .kb-scroll__hint {
    display: block;
    margin: var(--sp-2) 0 0;
    font-size: var(--fs-xs);
    color: var(--color-text-2);
  }
  .kb-test__detected {
    margin-left: 0;
    max-width: 100%;
    height: auto;
    min-height: 22px;
    padding-block: 2px;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  /* The controls row itself must be allowed to wrap, or the chip is pushed
     under the dock no matter how it behaves. */
  .kb-test__detected {
    flex: 1 1 100%;
  }
}
.kb-test__extra {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
}
.kb-test__extra-title {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--color-text);
}
.kb-test__extra-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-1-5);
}
.chip {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 var(--sp-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xs);
  background: var(--color-surface-2);
  color: var(--color-text-2);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
}
</style>
