<template>
  <div
    class="tl"
    :class="{ 'tl--wide': hasAside, 'tl--with-aside': hasAside }"
  >
    <div class="tl__main">
      <div
        v-if="$slots.instructions"
        class="tl__instructions"
      >
        <Info
          :size="15"
          aria-hidden="true"
          class="tl__instructions-icon"
        />
        <span class="tl__instructions-text">
          <slot name="instructions" />
        </span>
      </div>

      <div class="tl__stage">
        <div class="tl__stage-head">
          <span
            v-if="live"
            class="tl__live"
            data-testid="live-badge"
          >
            <span
              class="tl__live-dot"
              aria-hidden="true"
            />
            {{ t('testLayout.live') }}
          </span>
          <span
            v-else
            class="tl__idle"
            data-testid="idle-badge"
          >{{ t('testLayout.idle') }}</span>
        </div>
        <div class="tl__stage-body">
          <slot name="visual" />
          <slot />
        </div>
      </div>

      <div
        v-if="$slots.controls"
        class="tl__toolbar"
      >
        <slot name="controls" />
      </div>

      <div
        v-if="$slots.metrics"
        class="tl__metrics"
      >
        <KitStatGrid>
          <slot name="metrics" />
        </KitStatGrid>
      </div>
    </div>

    <aside
      v-if="hasAside"
      class="tl__aside"
    >
      <section
        v-if="metrics && metrics.length"
        class="surface tl__readings"
      >
        <div class="tl__readings-head">
          <span class="tl__readings-title">{{ t('testLayout.readings') }}</span>
          <span
            v-if="live"
            class="tl__live"
            data-testid="readings-live"
          >
            <span
              class="tl__live-dot"
              aria-hidden="true"
            />
            {{ t('testLayout.live') }}
          </span>
          <span
            v-else
            class="tl__idle"
            data-testid="readings-idle"
          >{{ t('testLayout.idle') }}</span>
        </div>
        <dl class="tl__readings-list">
          <div
            v-for="m in metrics"
            :key="m.key"
            class="tl__reading"
          >
            <dt class="tl__reading-label">
              {{ t(m.labelKey) }}
            </dt>
            <dd
              class="tl__reading-value"
              :style="{ color: toneColor(m.tone) }"
            >
              {{ formatValue(m.value) }}<span
                v-if="m.unit"
                class="tl__reading-unit"
              >{{ m.unit }}</span>
            </dd>
          </div>
        </dl>
      </section>

      <slot name="aside" />

      <!-- U6: a module's aside help slot is wrapped in the standard callout, so
           every module gets the same note treatment without repeating markup. -->
      <KitCallout
        v-if="$slots.help"
        class="tl__help"
        tone="neutral"
      >
        <slot name="help" />
      </KitCallout>
    </aside>

    <div
      v-if="failing"
      class="surface tl__fail"
      data-testid="fail-panel"
      @keydown.esc="cancelFail"
    >
      <label
        class="tl__fail-label"
        for="tl-fail-note"
      >{{ t('testLayout.failQuestion') }}</label>
      <textarea
        id="tl-fail-note"
        ref="noteRef"
        v-model="note"
        class="tl__fail-input"
        rows="3"
        :placeholder="t('testLayout.failPlaceholder')"
      />
      <div class="tl__fail-actions">
        <KitButton
          variant="ghost"
          size="sm"
          @click="cancelFail"
        >
          {{ t('buttons.cancel') }}
        </KitButton>
        <KitButton
          variant="danger"
          size="sm"
          data-testid="fail-confirm-button"
          @click="confirmFail"
        >
          {{ t('testLayout.markFailed') }}
        </KitButton>
      </div>
    </div>

    <div class="tl__dock-wrap">
      <div
        class="tl__dock"
        role="toolbar"
        :aria-label="title"
      >
        <div class="tl__dock-left">
          <template v-if="suggestion">
            <span
              class="tl__suggestion"
              :class="`tl__suggestion--${suggestion.verdict}`"
            >
              <Sparkles
                :size="13"
                aria-hidden="true"
              />
              <span class="tl__suggestion-text">
                {{ t(suggestion.reasonKey, (suggestion.params ?? {}) as Record<string, unknown>) }}
              </span>
            </span>
            <KitButton
              variant="secondary"
              size="sm"
              @click="acceptSuggestion"
            >
              {{ t('buttons.accept') }}
            </KitButton>
          </template>
          <template v-else>
            <StatusLight :status="status" />
            <!-- Not a live region: the verdict is announced once by the toast
                 (role=status) so a screen reader hears it a single time. -->
            <span class="tl__status">{{ t(`status.${status}`) }}</span>
          </template>
        </div>

        <div class="tl__dock-actions">
          <KitButton
            variant="ghost"
            size="md"
            data-testid="retest-button"
            :aria-label="t('buttons.retry')"
            @click="onRetest"
          >
            <template #leading>
              <RotateCcw :size="15" />
            </template>
            <span class="tl__dock-label">{{ t('buttons.retry') }}</span>
          </KitButton>
          <KitButton
            variant="ghost"
            size="md"
            data-testid="skip-button"
            :aria-label="t('buttons.skip')"
            @click="onSkip"
          >
            <template #leading>
              <SkipForward :size="15" />
            </template>
            <span class="tl__dock-label">{{ t('buttons.skip') }}</span>
          </KitButton>
          <KitButton
            ref="failBtnRef"
            variant="danger"
            size="md"
            data-testid="fail-button"
            @click="onFail"
          >
            <template #leading>
              <X :size="16" />
            </template>
            {{ t('buttons.fail') }}
          </KitButton>
          <KitButton
            variant="ghost"
            size="md"
            class="tl__pass"
            data-testid="pass-button"
            :disabled="!canPass"
            @click="onPass"
          >
            <template #leading>
              <Check :size="16" />
            </template>
            {{ t('buttons.pass') }}
          </KitButton>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useSlots, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import type { Metric, Suggestion } from '@/core/types'
import { pass, fail, skip, start, getStatus, getResult, isLive, setMetrics, suggest } from '@/core/results'
import { useGuided } from '@/ui/shell/useGuided'
import { useModuleStates } from '@/ui/shell/useModuleStates'
import { showToast } from '@/ui/toast'
import { announce } from '@/ui/shell/announcer'
import StatusLight from '@/ui/StatusLight.vue'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import KitStatGrid from '@/ui/kit/KitStatGrid.vue'
import { Info, Check, X, SkipForward, RotateCcw, Sparkles } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    testId: string
    title: string
    details?: Record<string, string | number | boolean>
    canPass?: boolean
    metrics?: Metric[]
  }>(),
  {
    details: () => ({}),
    canPass: true,
    metrics: undefined,
  },
)

const slots = useSlots()
const { t, locale } = useI18n()
/* The router is optional: TestLayout is mounted without one in unit tests, and
   a missing router must not break the whole component (V3). */
const router = useRouter()
const guided = useGuided()
const { nextUp } = useModuleStates()

const failing = ref(false)
const note = ref('')
const noteRef = ref<HTMLTextAreaElement | null>(null)
const failBtnRef = ref<{ focus: () => void } | null>(null)

const metrics = computed<Metric[]>(() => props.metrics ?? [])
const hasAside = computed(() => Boolean(slots.aside) || Boolean(slots.help) || metrics.value.length > 0)

const status = computed(() => getStatus(props.testId))
const suggestion = computed<Suggestion | null>(() => getResult(props.testId)?.suggestion ?? null)
/** U2: "Live" only while the module reports streaming data, "Idle" otherwise. */
const live = computed(() => isLive(props.testId))

// The pill replaces the status word inside the dock, so the polite status
// region is unmounted at the exact moment the suggestion appears. Announce the
// suggestion once through the shared (rate-limited) region instead.
watch(suggestion, (s) => {
  if (!s) return
  announce(t(s.reasonKey, (s.params ?? {}) as Record<string, unknown>))
})

function toneColor(tone?: Metric['tone']): string {
  switch (tone) {
    case 'success':
      return 'var(--color-success)'
    case 'warning':
      return 'var(--color-warning)'
    case 'danger':
      return 'var(--color-danger)'
    case 'info':
      return 'var(--color-info)'
    default:
      return 'var(--color-text)'
  }
}

function formatValue(value: Metric['value']): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? t('testLayout.yes') : t('testLayout.no')
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '—'
    const digits = Math.abs(value) < 10 ? 2 : 1
    return new Intl.NumberFormat(locale.value, { maximumFractionDigits: digits }).format(value)
  }
  return value
}

function focusFailButton(): void {
  // failBtnRef is a component instance and KitButton exposes no focus(); the
  // DOM lookup is the real target, the ref only covers a detached tree.
  const el = document.querySelector<HTMLElement>('[data-testid="fail-button"]') ?? failBtnRef.value
  el?.focus?.()
}

function onPass(): void {
  if (!props.canPass) return
  pass(props.testId, props.details, metrics.value.length ? { metrics: metrics.value } : undefined)
  showToast(t('toast.passed', { name: props.title }))
  scheduleAdvance()
}

function onFail(): void {
  failing.value = true
  void nextTick(() => noteRef.value?.focus())
}

function cancelFail(): void {
  failing.value = false
  note.value = ''
  void nextTick(focusFailButton)
}

function confirmFail(): void {
  fail(
    props.testId,
    props.details,
    note.value.trim(),
    metrics.value.length ? { metrics: metrics.value } : undefined,
  )
  failing.value = false
  note.value = ''
  showToast(t('toast.failed', { name: props.title }))
  // The panel disappears with the confirm button inside it; without this the
  // keyboard user is dropped back to <body> when there is no next test to
  // advance to.
  void nextTick(focusFailButton)
  scheduleAdvance()
}

function onSkip(): void {
  skip(props.testId, props.details, metrics.value.length ? { metrics: metrics.value } : undefined)
  showToast(t('toast.skipped', { name: props.title }))
  // V3: a verdict is the tester's decision — cancel any pending advance rather
  // than re-arming one, so the page they are on does not navigate away 700 ms
  // later. Modules must not keep their own advance timer (single owner).
  clearAdvance()
}

function onRetest(): void {
  start(props.testId)
}

function acceptSuggestion(): void {
  const s = suggestion.value
  if (!s) return
  if (s.verdict === 'pass') {
    pass(props.testId, props.details, metrics.value.length ? { metrics: metrics.value } : undefined)
  } else {
    fail(
      props.testId,
      props.details,
      '',
      metrics.value.length ? { metrics: metrics.value } : undefined,
    )
  }
  suggest(props.testId, null)
  showToast(t('toast.accepted', { name: props.title }))
  scheduleAdvance()
}

/** V3: the guided-advance timer, kept so it can be cancelled on unmount,
 *  on manual navigation and before it is re-armed. */
const advanceTimer = ref<number | null>(null)

function clearAdvance(): void {
  if (advanceTimer.value === null) return
  window.clearTimeout(advanceTimer.value)
  advanceTimer.value = null
}

function scheduleAdvance(): void {
  if (!guided.guided.value) return
  clearAdvance()
  advanceTimer.value = window.setTimeout(() => {
    advanceTimer.value = null
    if (!guided.guided.value) return
    const next = nextUp(props.testId)
    // W5 review #5: the timer must not leave an unhandled rejection behind.
    void router?.push(next ? `/test/${next.id}` : '/report').catch((err: unknown) => {
      console.error('guided advance navigation failed', err)
    })
  }, 700)
}

// Manual navigation cancels a pending advance: the tester chose where to go.
watch(
  () => router?.currentRoute.value.fullPath,
  () => clearAdvance(),
)

onBeforeUnmount(clearAdvance)

// Arm (or re-arm) when the tester toggles guided mode ON while this page is
// open. Deliberately NOT immediate: mounting a page must never arm an advance,
// or the tester is navigated off a page they just opened. A verdict arms it.
watch(
  () => guided.guided.value,
  (on) => {
    if (on) scheduleAdvance()
    else clearAdvance()
  },
)

// V5: TestLayout is the single owner of the results-store metrics. A module
// hands its readings up through this prop and never calls setMetrics itself;
// the watcher below is the only writer (see docs/ARCHITECTURE.md).
watch(
  () => props.metrics,
  (v) => {
    if (v) setMetrics(props.testId, v)
  },
  { deep: true, immediate: true },
)

defineExpose({ note, failing, confirmFail, cancelFail, status })
</script>

<style scoped>
.tl {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--sp-5);
  align-items: start;
}
.tl--wide {
  grid-template-columns: minmax(0, 1fr) var(--aside-w);
}

.tl__main {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  min-width: 0;
}

/* instructions bar */
.tl__instructions {
  display: flex;
  align-items: flex-start;
  gap: var(--sp-2);
  padding: var(--sp-2-5) var(--sp-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-2);
  font-size: var(--fs-sm);
  color: var(--color-text-2);
  line-height: var(--lh-snug);
}
.tl__instructions-icon {
  flex-shrink: 0;
  color: var(--color-accent-text);
}
.tl__instructions-text {
  min-width: 0;
}

/* instrument stage */
.tl__stage {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-2), var(--inner-highlight);
  background:
    radial-gradient(80% 60% at 50% 0%, var(--color-accent-soft), transparent 70%),
    linear-gradient(var(--grid-line) 1px, transparent 1px),
    linear-gradient(90deg, var(--grid-line) 1px, transparent 1px),
    var(--color-surface-1);
  background-size:
    auto,
    32px 32px,
    32px 32px,
    auto;
  overflow: hidden;
}
.tl__stage-head {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  height: 36px;
  padding: 0 var(--sp-3);
  border-bottom: 1px solid var(--color-border);
}
.tl__live {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1-5);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  text-transform: uppercase;
  letter-spacing: var(--ls-wide);
  color: var(--color-success);
  white-space: nowrap;
}
.tl__live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-success);
  box-shadow: 0 0 0 3px var(--color-success-soft);
  animation: tl-blink 2s var(--ease-in-out) infinite;
}
/* U2: the neutral counterpart of .tl__live — nothing is streaming. */
.tl__idle {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1-5);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  text-transform: uppercase;
  letter-spacing: var(--ls-wide);
  color: var(--color-text-3);
  white-space: nowrap;
}
@keyframes tl-blink {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tl__live-dot {
    animation: none;
  }
}
.tl__stage-title {
  font-family: var(--font-mono);
  font-size: var(--fs-3);
  color: var(--color-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tl__stage-body {
  padding: var(--sp-6);
  min-width: 0;
}

/* controls toolbar */
.tl__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface-1);
}

/* aside */
.tl__aside {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  position: sticky;
  top: calc(var(--topbar-h) + var(--sp-4));
  /* the sticky column must not slide under the verdict dock */
  max-height: calc(100vh - var(--topbar-h) - 120px);
  overflow-y: auto;
  min-width: 0;
}
.tl__readings {
  overflow: hidden;
}
.tl__readings-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-2-5) var(--sp-3);
  border-bottom: 1px solid var(--color-border);
}
.tl__readings-title {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--color-text);
}
.tl__readings-list {
  margin: 0;
}
.tl__reading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--sp-1) var(--sp-3);
  padding: var(--sp-2) var(--sp-3);
}
.tl__reading + .tl__reading {
  border-top: 1px solid var(--color-border);
}
.tl__reading-label {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
  flex-shrink: 0;
  max-width: 45%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tl__reading-value {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-md);
  font-weight: var(--fw-semibold);
  font-variant-numeric: tabular-nums;
  text-align: right;
  min-width: 0;
  overflow-wrap: anywhere;
}
.tl__reading-unit {
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
  margin-left: var(--sp-1);
  font-family: var(--font-body);
  font-weight: var(--fw-regular);
}

/* fail panel */
.tl__fail {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  padding: var(--sp-4);
  box-shadow: var(--shadow-3);
}
.tl__fail-label {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--color-text);
}
.tl__fail-input {
  width: 100%;
  resize: vertical;
}

/* verdict dock */
.tl__dock-wrap {
  grid-column: 1 / -1;
  position: sticky;
  bottom: var(--sp-4);
  z-index: var(--z-sticky);
  padding-bottom: var(--sp-4);
}
.tl__dock {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-2) var(--sp-2) var(--sp-2) var(--sp-4);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-xl);
  background: color-mix(in srgb, var(--color-surface-1) 88%, transparent);
  backdrop-filter: saturate(160%) blur(16px);
  box-shadow: var(--shadow-3);
}
.tl__dock-left {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  min-width: 0;
}
.tl__status {
  font-size: var(--fs-sm);
  color: var(--color-text-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tl__suggestion {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1-5);
  min-width: 0;
  padding: var(--sp-1) var(--sp-2-5);
  border-radius: var(--radius-pill);
  border: 1px solid transparent;
  font-size: var(--fs-sm);
}
.tl__suggestion--pass {
  background: var(--color-success-soft);
  border-color: var(--color-success-line);
  color: var(--color-success);
}
.tl__suggestion--fail {
  background: var(--color-danger-soft);
  border-color: var(--color-danger-line);
  color: var(--color-danger);
}
.tl__suggestion-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tl__dock-actions {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  flex-shrink: 0;
}
/* U5: a disabled Pass button is the standard disabled control, not a faded
   success colour (the success fill is the enabled-state affordance). */
.tl__pass,
.tl__pass:hover:not(:disabled) {
  background: var(--color-success);
  border-color: var(--color-success);
  color: var(--color-on-success);
  min-width: 104px;
  /* U5: colour must not animate on this button. It is disabled on some
     modules, so it paints one colour and then switches to the neutral
     disabled look on mount — a colour transition on the first frames, which
     theme-boot forbids. Keep the hover lift, drop the colour tween. */
  transition: box-shadow var(--dur-2) var(--ease-out), transform var(--dur-1) var(--ease-out);
}
.tl__pass:disabled,
.tl__pass:disabled:hover {
  background: var(--color-surface-1);
  border-color: var(--color-border-strong);
  color: var(--color-text-2);
  opacity: 0.5;
  box-shadow: none;
  cursor: not-allowed;
  transform: none;
  /* U5: the disabled look is not a state change to animate — without this the
     button paints enabled (success) and then transitions to neutral on mount,
     which is a colour transition on the first frames (theme-boot asserts none). */
  transition: none;
}
.tl__pass:hover:not(:disabled) {
  box-shadow: 0 8px 24px -8px var(--color-success);
}

@media (max-width: 1179px) {
  .tl--wide {
    grid-template-columns: minmax(0, 1fr);
  }
  .tl__aside {
    position: static;
    max-height: none;
    overflow-y: visible;
  }
}

/* with an aside the dock belongs to the main column only, so it ends at the
   stage's right edge instead of running under the Readings column */
.tl--with-aside .tl__dock-wrap {
  grid-column: 1;
}

@media (max-width: 639px) {
  .tl__stage-body {
    padding: var(--sp-3);
  }
  .tl__dock {
    flex-direction: column;
    align-items: stretch;
    gap: var(--sp-3);
    padding: var(--sp-3);
  }
  .tl__dock-actions {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  /* the four actions share the row equally: the Pass button's 104px
     min-width pushed its right edge 14px past the dock at 390px */
  .tl__pass,
  .tl__pass:hover:not(:disabled) {
    min-width: 0;
  }
  .tl__dock-label {
    display: none;
  }
}

/* W5 visual E: the verdict pill ellipsized between 640 and 1023px (the range
   where the dock is still one row but the Readings aside is gone). The same wrap
   rules as the narrow layout apply up to 1023px. */
@media (max-width: 1023px) {
  /* W5 visual F: the verdict dock is sticky at the bottom of the viewport, so
     the document scroller (not .tl, which is not a scroll container) needs the
     bottom padding. 144px covers the tallest dock at this width (two rows plus a
     wrapped suggestion) and its 16px offset, so an anchored jump or
     scrollIntoView lands above it instead of behind it. */
  :global(html:has(.tl__dock)) {
    scroll-padding-bottom: calc(var(--sp-6) * 6);
  }
  .tl__suggestion {
    align-items: flex-start;
  }
  .tl__suggestion-text {
    overflow: visible;
    text-overflow: clip;
    white-space: normal;
  }
}
</style>
