<template>
  <main class="kit-page">
    <h1
      tabindex="-1"
      class="kit-page__title"
    >
      {{ t('kit.title') }}
    </h1>
    <p class="kit-page__subtitle">
      {{ t('kit.subtitle') }}
    </p>

    <div class="kit-page__theme">
      <KitSegmented
        v-model="theme"
        :options="themeOptions"
        :label="t('kit.theme')"
      />
    </div>

    <KitSection
      :eyebrow="t('kit.sections.buttons')"
      :title="t('kit.sections.buttons')"
    >
      <div class="kit-page__row">
        <KitButton variant="primary">
          Primary
        </KitButton>
        <KitButton variant="secondary">
          Secondary
        </KitButton>
        <KitButton variant="ghost">
          Ghost
        </KitButton>
        <KitButton variant="danger">
          Danger
        </KitButton>
      </div>
      <div class="kit-page__row">
        <KitButton
          size="sm"
          variant="primary"
          :loading="true"
        >
          Loading
        </KitButton>
        <KitButton
          size="lg"
          variant="secondary"
          :block="false"
        >
          Large
        </KitButton>
        <KitButton
          variant="primary"
          icon-only
          aria-label="Add"
        >
          <Plus />
        </KitButton>
      </div>
    </KitSection>

    <KitSection
      :eyebrow="t('kit.sections.cards')"
      :title="t('kit.sections.cards')"
    >
      <div class="kit-page__grid">
        <KitCard tone="default">
          <template #header>
            Default card
          </template>
          Body content with default tone.
          <template #footer>
            Footer
          </template>
        </KitCard>
        <KitCard tone="raised">
          <template #header>
            Raised card
          </template>
          Raised tone with deeper shadow.
        </KitCard>
        <KitCard tone="inset">
          <template #header>
            Inset card
          </template>
          Inset surface.
        </KitCard>
        <KitCard
          tone="default"
          interactive
        >
          Interactive card (hover)
        </KitCard>
      </div>
    </KitSection>

    <KitSection
      :eyebrow="t('kit.sections.badges')"
      :title="t('kit.sections.badges')"
    >
      <div class="kit-page__row">
        <KitBadge tone="neutral">
          Neutral
        </KitBadge>
        <KitBadge tone="accent">
          Accent
        </KitBadge>
        <KitBadge tone="success">
          Success
        </KitBadge>
        <KitBadge tone="warning">
          Warning
        </KitBadge>
        <KitBadge tone="danger">
          Danger
        </KitBadge>
        <KitBadge tone="info">
          Info
        </KitBadge>
      </div>
      <div class="kit-page__row">
        <KitBadge
          tone="accent"
          dot
          uppercase
        >
          Live
        </KitBadge>
        <KitStatusBadge status="pending" />
        <KitStatusBadge status="running" />
        <KitStatusBadge status="passed" />
        <KitStatusBadge status="failed" />
        <KitStatusBadge status="skipped" />
      </div>
    </KitSection>

    <KitSection
      :eyebrow="t('kit.sections.metrics')"
      :title="t('kit.sections.metrics')"
    >
      <KitStatGrid>
        <KitMetric
          label="CPU load"
          :value="cpu"
          unit="%"
          hint="Across all cores"
          tone="accent"
        />
        <KitMetric
          label="Memory"
          :value="null"
          unit="GB"
          hint="Unavailable"
        />
        <KitMetric
          label="Temp"
          value="62.4"
          unit="°C"
          tone="warning"
          size="lg"
        />
      </KitStatGrid>
    </KitSection>

    <KitSection
      :eyebrow="t('kit.sections.meters')"
      :title="t('kit.sections.meters')"
    >
      <div class="kit-page__stack">
        <KitMeter
          :value="level"
          :peak="peak"
          label="Level"
          unit="dBFS"
          show-value
          :zones="meterZones"
        />
        <KitMeter
          :value="60"
          :segments="12"
          label="VU"
          :zones="meterZones"
        />
        <div class="kit-page__row">
          <KitGauge
            :value="gaugeValue"
            label="THD"
            unit="%"
            :decimals="1"
            :zones="gaugeZones"
          />
          <KitRing
            :progress="ringProgress"
            label="Progress"
          >
            <span class="kit-page__ring-text">{{ Math.round(ringProgress * 100) }}%</span>
          </KitRing>
          <KitSparkline
            :values="sparkValues"
            :fill="true"
            label="Signal"
          />
        </div>
      </div>
    </KitSection>

    <KitSection
      :eyebrow="t('kit.sections.inputs')"
      :title="t('kit.sections.inputs')"
    >
      <div class="kit-page__stack">
        <KitSelect
          v-model="selectValue"
          :options="selectOptions"
          label="Input device"
          hint="Choose a microphone"
        />
        <KitSwitch
          v-model="switchValue"
          label="Monitoring"
          description="Enable live monitoring"
        />
        <KitSegmented
          v-model="segValue"
          :options="segOptions"
          label="Range"
        />
        <KitTabs
          v-model="tabValue"
          :tabs="tabOptions"
          label="Views"
        >
          <template #panel="{ active }">
            <p>{{ t('kit.activeTab', { active }) }}</p>
          </template>
        </KitTabs>
      </div>
    </KitSection>

    <KitSection
      :eyebrow="t('kit.sections.feedback')"
      :title="t('kit.sections.feedback')"
    >
      <div class="kit-page__stack">
        <KitCallout
          tone="info"
          title="Info"
        >
          Informational message.
        </KitCallout>
        <KitCallout
          tone="success"
          title="Success"
        >
          Operation completed.
        </KitCallout>
        <KitCallout
          tone="warning"
          title="Warning"
          assertive
        >
          Check your settings.
        </KitCallout>
        <KitCallout
          tone="danger"
          title="Danger"
        >
          Something went wrong.
        </KitCallout>
        <KitEmptyState
          :icon="Mic"
          :title="t('kit.emptyTitle')"
          :body="t('kit.emptyBody')"
        >
          <template #actions>
            <KitButton variant="primary">
              {{ t('buttons.retry') }}
            </KitButton>
          </template>
        </KitEmptyState>
        <p>
          Press <KitKbd>Space</KitKbd> to continue.
        </p>
      </div>
    </KitSection>

    <KitSection
      :eyebrow="t('kit.sections.typography')"
      :title="t('kit.sections.typography')"
    >
      <div class="kit-page__type">
        <p class="kit-page__display">
          Display type
        </p>
        <h1 class="kit-page__h1">
          Heading 1
        </h1>
        <h2 class="kit-page__h2">
          Heading 2
        </h2>
        <h3 class="kit-page__h3">
          Heading 3
        </h3>
        <h4 class="kit-page__h4">
          Heading 4
        </h4>
        <p>Body text in Inter Variable.</p>
        <p class="kit-page__small">
          Small text
        </p>
        <p class="kit-page__mono">
          ‑12.4 dBFS
        </p>
      </div>
    </KitSection>

    <KitSection
      :eyebrow="t('kit.swatches')"
      :title="t('kit.swatches')"
    >
      <div class="kit-page__swatches">
        <div
          v-for="token in swatches"
          :key="token"
          class="kit-page__swatch"
        >
          <span
            class="kit-page__swatch-color"
            :style="{ background: `var(${token})` }"
          />
          <span class="kit-page__swatch-name">{{ token }}</span>
        </div>
      </div>
    </KitSection>

    <KitSection
      :eyebrow="t('kit.liveSignal')"
      :title="t('kit.liveSignal')"
    >
      <div class="kit-page__row">
        <KitMeter
          :value="level"
          label="Live level"
          show-value
        />
        <KitGauge
          :value="gaugeValue"
          label="Live gauge"
          :decimals="1"
        />
        <KitSparkline
          :values="sparkValues"
          :fill="true"
        />
      </div>
    </KitSection>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  KitBadge,
  KitButton,
  KitCallout,
  KitCard,
  KitEmptyState,
  KitGauge,
  KitKbd,
  KitMeter,
  KitMetric,
  KitRing,
  KitSection,
  KitSegmented,
  KitSelect,
  KitSparkline,
  KitStatGrid,
  KitStatusBadge,
  KitSwitch,
  KitTabs,
} from '@/ui/kit'
import { Mic, Plus } from 'lucide-vue-next'

const { t } = useI18n()

// Start from the theme the shell already resolved (system, stored or toggled)
// rather than a hardcoded 'dark' corrected in onMounted: the correction landed
// a tick after mount and animated the control from the wrong option to the
// right one on every load of /kit.
const theme = ref<'dark' | 'light'>(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')
const themeOptions = computed(() => [
  { value: 'dark', label: t('theme.dark') },
  { value: 'light', label: t('theme.light') },
])

function applyTheme(v: 'dark' | 'light'): void {
  document.documentElement.dataset.theme = v
  try {
    localStorage.setItem('pc-test-online:theme', v)
  } catch {
    // ignore
  }
}

watch(theme, applyTheme)

onMounted(() => {
  startSignal()
})

// live signal
const cpu = ref(42)
const level = ref(30)
const peak = ref(70)
const gaugeValue = ref(4.2)
const ringProgress = ref(0.4)
const sparkValues = ref<number[]>(Array.from({ length: 24 }, () => 20 + Math.random() * 60))
const switchValue = ref(false)
const selectValue = ref('a')
const selectOptions = [
  { value: 'a', label: 'Built-in mic' },
  { value: 'b', label: 'USB mic' },
]
const segValue = ref('mid')
const segOptions = [
  { value: 'low', label: 'Low' },
  { value: 'mid', label: 'Mid' },
  { value: 'high', label: 'High' },
]
const tabValue = ref('a')
const tabOptions = [
  { value: 'a', label: 'Overview' },
  { value: 'b', label: 'Details' },
]

const meterZones = [
  { from: 0, tone: 'success' as const },
  { from: 60, tone: 'warning' as const },
  { from: 80, tone: 'danger' as const },
]
const gaugeZones = [
  { from: 0, tone: 'success' as const },
  { from: 5, tone: 'warning' as const },
  { from: 8, tone: 'danger' as const },
]

const swatches = [
  '--color-bg',
  '--color-surface-1',
  '--color-surface-2',
  '--color-surface-3',
  '--color-border',
  '--color-border-strong',
  '--color-text',
  '--color-text-2',
  '--color-text-3',
  '--color-accent',
  '--color-accent-hover',
  '--color-on-accent',
  '--color-accent-text',
  '--color-accent-soft',
  '--color-data-2',
  '--color-data-3',
  '--color-success',
  '--color-warning',
  '--color-danger',
  '--color-info',
  '--color-success-soft',
  '--color-warning-soft',
  '--color-danger-soft',
  '--color-info-soft',
  '--color-on-success',
  '--color-on-warning',
  '--color-on-danger',
  '--color-overlay',
  '--grid-dot',
]

let raf = 0
function prefersReduced(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function startSignal(): void {
  if (prefersReduced()) {
    // static values
    level.value = 40
    peak.value = 60
    gaugeValue.value = 4.2
    ringProgress.value = 0.5
    return
  }
  const tick = (): void => {
    const t = performance.now() / 1000
    level.value = 30 + Math.sin(t * 2) * 20 + Math.random() * 5
    peak.value = Math.max(peak.value * 0.98, level.value)
    gaugeValue.value = 3 + Math.sin(t * 0.7) * 2 + Math.random() * 0.5
    ringProgress.value = 0.3 + (Math.sin(t * 0.5) + 1) * 0.25
    sparkValues.value = [...sparkValues.value.slice(1), 20 + Math.sin(t * 3) * 25 + Math.random() * 20]
    cpu.value = Math.round(30 + Math.sin(t) * 20)
    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}

onUnmounted(() => {
  if (raf) cancelAnimationFrame(raf)
})
</script>

<style scoped>
.kit-page {
  max-width: var(--content-max);
  margin: 0 auto;
  padding: var(--sp-8) var(--sp-4);
  display: flex;
  flex-direction: column;
  gap: var(--sp-8);
}
.kit-page__title {
  font-family: var(--font-display);
  font-size: var(--fs-5xl);
  font-weight: var(--fw-bold);
  letter-spacing: var(--ls-tight);
  line-height: var(--lh-tight);
  margin: 0;
}
.kit-page__subtitle {
  color: var(--color-text-3);
  font-size: var(--fs-lg);
  margin: 0;
}
.kit-page__theme {
  align-self: flex-start;
}
.kit-page__row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-3);
  align-items: center;
}
.kit-page__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: var(--sp-4);
}
.kit-page__stack {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}
.kit-page__swatches {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: var(--sp-2);
}
.kit-page__swatch {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  font-size: var(--fs-xs);
  font-family: var(--font-mono);
  color: var(--color-text-2);
}
.kit-page__swatch-color {
  width: 20px;
  height: 20px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border);
  flex-shrink: 0;
}
.kit-page__swatch-name {
  overflow: visible;
  text-overflow: clip;
  white-space: normal;
  overflow-wrap: anywhere;
  font-size: var(--fs-xs);
}
.kit-page__type {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}
.kit-page__display {
  font-family: var(--font-display);
  font-size: var(--fs-5xl);
  font-weight: var(--fw-bold);
  letter-spacing: var(--ls-tight);
  line-height: var(--lh-tight);
  margin: 0;
}
.kit-page__h1 {
  font-family: var(--font-display);
  font-size: var(--fs-4xl);
  font-weight: var(--fw-semibold);
  letter-spacing: var(--ls-tight);
  line-height: var(--lh-tight);
  margin: 0;
}
.kit-page__h2 {
  font-family: var(--font-display);
  font-size: var(--fs-3xl);
  font-weight: var(--fw-semibold);
  letter-spacing: var(--ls-tight);
  line-height: var(--lh-tight);
  margin: 0;
}
.kit-page__h3 {
  font-family: var(--font-display);
  font-size: var(--fs-xl);
  font-weight: var(--fw-semibold);
  letter-spacing: var(--ls-tight);
  line-height: var(--lh-tight);
  margin: 0;
}
.kit-page__h4 {
  font-family: var(--font-display);
  font-size: var(--fs-lg);
  font-weight: var(--fw-semibold);
  letter-spacing: var(--ls-tight);
  line-height: var(--lh-tight);
  margin: 0;
}
.kit-page__small {
  font-size: var(--fs-sm);
  color: var(--color-text-3);
  margin: 0;
}
.kit-page__mono {
  font-family: var(--font-mono);
  font-size: var(--fs-md);
  font-variant-numeric: tabular-nums;
  margin: 0;
}
.kit-page__ring-text {
  font-family: var(--font-mono);
  font-size: var(--fs-sm);
  color: var(--color-text);
}
</style>

