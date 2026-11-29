<template>
  <section
    class="test-layout"
    :aria-label="title"
  >
    <KitCallout
      v-if="$slots.instructions"
      tone="neutral"
      :icon="Info"
    >
      <slot name="instructions" />
    </KitCallout>

    <div
      v-if="$slots.visual"
      class="test-layout__visual"
    >
      <KitCard
        tone="inset"
        padding="lg"
      >
        <slot name="visual" />
      </KitCard>
    </div>

    <div
      v-if="$slots.controls"
      class="test-layout__controls"
    >
      <slot name="controls" />
    </div>

    <div class="test-layout__body">
      <slot />
    </div>

    <div
      v-if="$slots.metrics || (metrics && metrics.length)"
      class="test-layout__metrics"
    >
      <KitStatGrid>
        <slot name="metrics" />
        <KitMetric
          v-for="m in (metrics ?? [])"
          :key="m.key"
          :label="t(m.labelKey)"
          :value="typeof m.value === 'boolean' ? String(m.value) : (m.value as string | number | null)"
          :unit="m.unit"
          :tone="metricTone(m.tone)"
          size="sm"
        />
      </KitStatGrid>
    </div>

    <aside
      v-if="$slots.aside"
      class="test-layout__aside"
    >
      <slot name="aside" />
    </aside>

    <div
      v-if="failing"
      class="test-layout__fail-panel"
    >
      <label for="fail-note">{{ t('buttons.failNote') }}</label>
      <textarea
        id="fail-note"
        ref="noteRef"
        v-model="note"
      />
      <div class="test-layout__fail-actions">
        <KitButton
          variant="danger"
          data-testid="fail-confirm-button"
          @click="confirmFail"
        >
          {{ t('buttons.confirm') }}
        </KitButton>
        <KitButton
          variant="ghost"
          @click="cancelFail"
        >
          {{ t('buttons.cancel') }}
        </KitButton>
      </div>
    </div>

    <div
      class="verdict-bar"
      role="toolbar"
      :aria-label="title"
    >
      <div class="verdict-bar__left">
        <template v-if="suggestion">
          <KitBadge
            :tone="suggestion.verdict === 'pass' ? 'success' : 'danger'"
            uppercase
          >
            {{ t(suggestion.reasonKey, (suggestion.params ?? {}) as Record<string, unknown>) }}
          </KitBadge>
          <KitButton
            size="sm"
            variant="secondary"
            @click="acceptSuggestion"
          >
            {{ t('buttons.accept') }}
          </KitButton>
        </template>
        <span
          v-else
          class="test-layout__status-live"
          aria-live="polite"
          aria-atomic="true"
        >
          {{ t(`status.${status}`) }}
        </span>
      </div>
      <div class="verdict-bar__right">
        <KitButton
          variant="ghost"
          size="sm"
          data-testid="retest-button"
          @click="onRetest"
        >
          <RotateCcw :size="14" />
          {{ t('buttons.retry') }}
        </KitButton>
        <KitButton
          variant="ghost"
          size="sm"
          data-testid="skip-button"
          @click="onSkip"
        >
          <SkipForward :size="14" />
          {{ t('buttons.skip') }}
        </KitButton>
        <KitButton
          ref="failBtnRef"
          variant="danger"
          size="sm"
          data-testid="fail-button"
          @click="onFail"
        >
          <X :size="14" />
          {{ t('buttons.fail') }}
        </KitButton>
        <KitButton
          variant="primary"
          size="sm"
          data-testid="pass-button"
          :disabled="!canPass"
          @click="onPass"
        >
          <Check :size="14" />
          {{ t('buttons.pass') }}
        </KitButton>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import type { Metric } from '@/core/types'
import { pass, fail, skip, start, getStatus, getResult, setMetrics, suggest } from '@/core/results'
import { getTestModules } from '@/core/registry'
import { useGuided } from '@/ui/shell/useGuided'
import { showToast } from '@/ui/toast'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCard from '@/ui/kit/KitCard.vue'
import KitBadge from '@/ui/kit/KitBadge.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import KitMetric from '@/ui/kit/KitMetric.vue'
import KitStatGrid from '@/ui/kit/KitStatGrid.vue'
import { Info, Check, X, SkipForward, RotateCcw } from 'lucide-vue-next'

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

const { t } = useI18n()
const router = useRouter()
const guided = useGuided()

const failing = ref(false)
const note = ref('')
const noteRef = ref<HTMLTextAreaElement | null>(null)


const status = computed(() => getStatus(props.testId))
const suggestion = computed(() => getResult(props.testId)?.suggestion ?? null)

function metricTone(tone?: Metric['tone']): 'default' | 'accent' | 'success' | 'warning' | 'danger' {
  switch (tone) {
    case 'success': return 'success'
    case 'warning': return 'warning'
    case 'danger': return 'danger'
    case 'info': return 'accent'
    default: return 'default'
  }
}

function onPass(): void {
  pass(props.testId, props.details ?? {}, props.metrics ? { metrics: props.metrics } : undefined)
  showToast(t('toast.passed', { name: props.title }))
  scheduleAdvance()
}

function onFail(): void {
  failing.value = true
  nextTick(() => { noteRef.value?.focus() })
}

function confirmFail(): void {
  fail(props.testId, props.details ?? {}, note.value, props.metrics ? { metrics: props.metrics } : undefined)
  failing.value = false
  note.value = ''
  showToast(t('toast.failed', { name: props.title }))
  scheduleAdvance()
}

function cancelFail(): void {
  failing.value = false
  note.value = ''
  nextTick(() => { (document.querySelector('[data-testid="fail-button"]') as HTMLElement | null)?.focus() })
}

function onSkip(): void {
  skip(props.testId, props.details ?? {}, props.metrics ? { metrics: props.metrics } : undefined)
  showToast(t('toast.skipped', { name: props.title }))
  scheduleAdvance()
}

function onRetest(): void {
  start(props.testId)
}

function acceptSuggestion(): void {
  const s = suggestion.value
  if (!s) return
  if (s.verdict === 'pass') pass(props.testId, props.details ?? {})
  else fail(props.testId, props.details ?? {})
  suggest(props.testId, null)
  showToast(t('toast.accepted', { name: props.title }))
  scheduleAdvance()
}

function scheduleAdvance(): void {
  if (!guided.guided.value) return
  window.setTimeout(() => {
    const modules = getTestModules()
    const next = modules.find((m) => {
      const s = getStatus(m.id)
      return m.id !== props.testId && s !== 'passed' && s !== 'failed' && s !== 'skipped'
    })
    if (next) router.push(`/test/${next.id}`)
    else router.push('/report')
  }, 700)
}

watch(
  () => props.metrics,
  (v) => {
    if (v) setMetrics(props.testId, v)
  },
  { deep: true, immediate: true },
)
</script>

<style scoped>
.test-layout {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}
.test-layout__visual {
  width: 100%;
}
.test-layout__controls {
  display: flex;
  gap: var(--sp-2);
  flex-wrap: wrap;
}
.test-layout__body {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}
.test-layout__metrics {
  width: 100%;
}
.test-layout__aside {
  width: 100%;
}
.test-layout__fail-panel {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  padding: var(--sp-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-2);
}
.test-layout__fail-panel textarea {
  width: 100%;
  min-height: 5rem;
  resize: vertical;
  padding: var(--sp-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface-1);
  color: var(--color-text);
  font: inherit;
}
.test-layout__fail-actions {
  display: flex;
  gap: var(--sp-2);
}
.test-layout__status-live {
  position: absolute;
  width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
}

.verdict-bar {
  position: sticky;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-3) var(--sp-4);
  background: color-mix(in srgb, var(--color-surface-1) 92%, transparent);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border-top: 1px solid var(--color-border);
  border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  z-index: var(--z-sticky);
  flex-wrap: wrap;
}
.verdict-bar__left, .verdict-bar__right {
  display: flex; align-items: center; gap: var(--sp-2); flex-wrap: wrap;
}
.verdict-bar__right { margin-left: auto; }

@media (max-width: 639px) {
  .verdict-bar__right {
    display: grid; grid-template-columns: repeat(4, 1fr); width: 100%;
    margin-left: 0;
  }
  .verdict-bar__right .kit-button { width: 100%; }
}
</style>
EOF