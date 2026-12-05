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

    <!-- F2: sentinel; the section below mounts once it nears the viewport. -->
    <div
      class="kit-page__sentinel"
      :data-kit-for="'buttons'"
    />
    <KitSection
      v-if="shown['buttons']"
      :title="t('kit.sections.buttons')"
    >
      <div class="kit-page__stack">
        <div class="kit-page__row">
          <KitButton variant="primary">
            {{ t('kit.primary') }}
          </KitButton>
          <KitButton variant="secondary">
            {{ t('kit.secondary') }}
          </KitButton>
          <KitButton variant="ghost">
            {{ t('kit.ghost') }}
          </KitButton>
          <KitButton variant="danger">
            {{ t('kit.danger') }}
          </KitButton>
        </div>
        <div class="kit-page__row">
          <KitButton
            size="sm"
            variant="primary"
            :loading="true"
          >
            {{ t('kit.loading') }}
          </KitButton>
          <KitButton
            size="lg"
            variant="secondary"
            :block="false"
          >
            {{ t('kit.large') }}
          </KitButton>
          <KitButton
            variant="primary"
            icon-only
            :aria-label="t('kit.add')"
          >
            <Plus />
          </KitButton>
        </div>
      </div>
    </KitSection>

    <!-- F2: sentinel; the section below mounts once it nears the viewport. -->
    <div
      class="kit-page__sentinel"
      :data-kit-for="'cards'"
    />
    <KitSection
      v-if="shown['cards']"
      :title="t('kit.sections.cards')"
    >
      <div class="kit-page__grid">
        <KitCard tone="default">
          <template #header>
            {{ t('kit.defaultCard') }}
          </template>
          {{ t('kit.defaultCardBody') }}
          <template #footer>
            {{ t('kit.footer') }}
          </template>
        </KitCard>
        <KitCard tone="raised">
          <template #header>
            {{ t('kit.raisedCard') }}
          </template>
          {{ t('kit.raisedCardBody') }}
        </KitCard>
        <KitCard tone="inset">
          <template #header>
            {{ t('kit.insetCard') }}
          </template>
          {{ t('kit.insetCardBody') }}
        </KitCard>
        <KitCard
          tone="default"
          interactive
        >
          {{ t('kit.interactiveCard') }}
        </KitCard>
      </div>
    </KitSection>

    <!-- F2: sentinel; the section below mounts once it nears the viewport. -->
    <div
      class="kit-page__sentinel"
      :data-kit-for="'badges'"
    />
    <KitSection
      v-if="shown['badges']"
      :title="t('kit.sections.badges')"
    >
      <div class="kit-page__stack">
        <div class="kit-page__row">
          <KitBadge tone="neutral">
            {{ t('kit.neutral') }}
          </KitBadge>
          <KitBadge tone="accent">
            {{ t('kit.accent') }}
          </KitBadge>
          <KitBadge tone="success">
            {{ t('kit.success') }}
          </KitBadge>
          <KitBadge tone="warning">
            {{ t('kit.warning') }}
          </KitBadge>
          <KitBadge tone="danger">
            {{ t('kit.danger') }}
          </KitBadge>
          <KitBadge tone="info">
            {{ t('kit.info') }}
          </KitBadge>
        </div>
        <div class="kit-page__row">
          <KitBadge
            tone="accent"
            dot
            uppercase
          >
            {{ t('kit.live') }}
          </KitBadge>
          <KitStatusBadge status="pending" />
          <KitStatusBadge status="running" />
          <KitStatusBadge status="passed" />
          <KitStatusBadge status="failed" />
          <KitStatusBadge status="skipped" />
        </div>
      </div>
    </KitSection>

    <!-- F2: sentinel; the section below mounts once it nears the viewport. -->
    <div
      class="kit-page__sentinel"
      :data-kit-for="'metrics'"
    />
    <KitSection
      v-if="shown['metrics']"
      :title="t('kit.sections.metrics')"
    >
      <KitStatGrid>
        <KitMetric
          :label="t('kit.cpuLoad')"
          :value="cpu"
          unit="%"
          :hint="t('kit.cpuHint')"
          tone="accent"
        />
        <KitMetric
          :label="t('kit.memory')"
          :value="null"
          unit="GB"
          :hint="t('kit.unavailable')"
        />
        <KitMetric
          :label="t('kit.temp')"
          value="62.4"
          unit="°C"
          tone="warning"
          size="lg"
        />
      </KitStatGrid>
    </KitSection>

    <!-- F2: sentinel; the section below mounts once it nears the viewport. -->
    <div
      class="kit-page__sentinel"
      :data-kit-for="'meters'"
    />
    <KitSection
      v-if="shown['meters']"
      :title="t('kit.sections.meters')"
    >
      <div class="kit-page__stack">
        <KitMeter
          :value="level"
          :peak="peak"
          :label="t('kit.level')"
          unit="dBFS"
          show-value
          :zones="meterZones"
        />
        <KitMeter
          :value="60"
          :segments="12"
          :label="t('kit.vu')"
          :zones="meterZones"
        />
        <div class="kit-page__row">
          <KitGauge
            :value="gaugeValue"
            :label="t('kit.thd')"
            unit="%"
            :decimals="1"
            :zones="gaugeZones"
          />
          <KitRing
            :progress="ringProgress"
            :label="t('kit.progress')"
          >
            <span class="kit-page__ring-text">{{ Math.round(ringProgress * 100) }}%</span>
          </KitRing>
          <KitSparkline
            :values="sparkValues"
            :fill="true"
            :label="t('kit.signal')"
          />
        </div>
      </div>
    </KitSection>

    <!-- F2: sentinel; the section below mounts once it nears the viewport. -->
    <div
      class="kit-page__sentinel"
      :data-kit-for="'inputs'"
    />
    <KitSection
      v-if="shown['inputs']"
      :title="t('kit.sections.inputs')"
    >
      <div class="kit-page__stack">
        <KitSelect
          v-model="selectValue"
          :options="selectOptions"
          :label="t('kit.inputDevice')"
          :hint="t('kit.inputHint')"
        />
        <KitSwitch
          v-model="switchValue"
          :label="t('kit.monitoring')"
          :description="t('kit.monitoringHint')"
        />
        <KitSegmented
          v-model="segValue"
          :options="segOptions"
          :label="t('kit.range')"
        />
        <KitTabs
          v-model="tabValue"
          :tabs="tabOptions"
          :label="t('kit.views')"
        >
          <template #panel />
        </KitTabs>
      </div>
    </KitSection>

    <!-- F2: sentinel; the section below mounts once it nears the viewport. -->
    <div
      class="kit-page__sentinel"
      :data-kit-for="'feedback'"
    />
    <KitSection
      v-if="shown['feedback']"
      :title="t('kit.sections.feedback')"
    >
      <div class="kit-page__stack">
        <KitCallout
          tone="info"
          :title="t('kit.info')"
        >
          {{ t('kit.infoBody') }}
        </KitCallout>
        <KitCallout
          tone="success"
          :title="t('kit.success')"
        >
          {{ t('kit.successBody') }}
        </KitCallout>
        <KitCallout
          tone="warning"
          :title="t('kit.warning')"
          assertive
        >
          {{ t('kit.warningBody') }}
        </KitCallout>
        <KitCallout
          tone="danger"
          :title="t('kit.danger')"
        >
          {{ t('kit.dangerBody') }}
        </KitCallout>
        <KitEmptyState
          :icon="Gamepad2"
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
          {{ t('kit.pressSpace', { key: t('kit.keySpace') }) }}
        </p>
      </div>
    </KitSection>

    <!-- F2: sentinel; the section below mounts once it nears the viewport. -->
    <div
      class="kit-page__sentinel"
      :data-kit-for="'typography'"
    />
    <KitSection
      v-if="shown['typography']"
      :title="t('kit.sections.typography')"
    >
      <div class="kit-page__type">
        <p class="kit-page__display">
          {{ t('kit.displayType') }}
        </p>
        <h1 class="kit-page__h1">
          {{ t('kit.heading1') }}
        </h1>
        <h2 class="kit-page__h2">
          {{ t('kit.heading2') }}
        </h2>
        <h3 class="kit-page__h3">
          {{ t('kit.heading3') }}
        </h3>
        <h4 class="kit-page__h4">
          {{ t('kit.heading4') }}
        </h4>
        <p>{{ t('kit.bodyText') }}</p>
        <p class="kit-page__small">
          {{ t('kit.smallText') }}
        </p>
        <p class="kit-page__mono">
          -12.4 dBFS
        </p>
      </div>
    </KitSection>

    <!-- F2: sentinel; the section below mounts once it nears the viewport. -->
    <div
      class="kit-page__sentinel"
      :data-kit-for="'layout'"
    />
    <KitSection
      v-if="shown['layout']"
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

    <!-- F2: sentinel; the section below mounts once it nears the viewport. -->
    <div
      class="kit-page__sentinel"
      :data-kit-for="'sign'"
    />
    <KitSection
      v-if="shown['sign']"
      :title="t('kit.liveSignal')"
    >
      <div class="kit-page__row kit-page__row--fill">
        <KitMeter
          :value="level"
          :label="t('kit.liveLevel')"
          show-value
        />
        <KitGauge
          :value="gaugeValue"
          :label="t('kit.liveGauge')"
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
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  KitBadge,
  KitButton,
  KitCallout,
  KitCard,
  KitEmptyState,
  KitGauge,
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
import { Gamepad2, Plus } from 'lucide-vue-next'

const { t } = useI18n()

/* F2 (S3): the kit route used to mount all ten sections at once, which is the
   whole of its 58.6 s mobile TBT on a loaded host. Each section is now gated on
   a flag that flips when its 1px sentinel comes within 300px of the viewport, so
   the first render only pays for what is on screen. */
const shown = reactive<Record<string, boolean>>({})
let observer: IntersectionObserver | null = null

onMounted(() => {
  startSignal()
  if (typeof IntersectionObserver === 'undefined') {
    for (const el of document.querySelectorAll<HTMLElement>('.kit-page__sentinel')) {
      shown[el.dataset.kitFor ?? ''] = true
    }
    return
  }
  observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        const key = (e.target as HTMLElement).dataset.kitFor
        if (key) shown[key] = true
        observer?.unobserve(e.target)
      }
    },
    { rootMargin: '300px 0px' },
  )
  for (const el of document.querySelectorAll<HTMLElement>('.kit-page__sentinel')) {
    observer.observe(el)
  }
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
const selectOptions = computed(() => [
  { value: 'a', label: t('kit.builtinMic') },
  { value: 'b', label: t('kit.usbMic') },
])
const segValue = ref('mid')
const segOptions = computed(() => [
  { value: 'low', label: t('kit.low') },
  { value: 'mid', label: t('kit.mid') },
  { value: 'high', label: t('kit.high') },
])
const tabValue = ref('a')
const tabOptions = computed(() => [
  { value: 'a', label: t('kit.overview') },
  { value: 'b', label: t('kit.details') },
])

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
  observer?.disconnect()
  observer = null
})
</script>

<style scoped>
.kit-page__sentinel {
  /* The observed placeholder: 1px tall so an unmounted section takes no space,
     and the observer still fires when it nears the viewport. */
  min-block-size: 1px;
}
.kit-page {
  max-width: var(--content-max);
  margin: 0 auto;
  /* K5: the shared page container — overview / report / 404 all pad their
     content by --sp-6, so the edge lands at the same x instead of 8px left. */
  padding: var(--sp-8) var(--sp-6);
  display: flex;
  flex-direction: column;
  gap: var(--sp-8);
}
/* KIT: the mobile gutter is --sp-4 (16px) everywhere else in the app. */
@media (max-width: 639px) {
  .kit-page { padding: var(--sp-6) var(--sp-4); }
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
.kit-page__row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-3);
  align-items: center;
}
/* KIT: the live-signal meter is a block that sized to its value label; it
   fills the row it sits in instead of rendering ~32px wide. */
.kit-page__row--fill > .kit-meter { flex: 1 1 160px; min-width: 0; }
/* P1: two 160px gauges side by side overflowed a 390px viewport to 407px. The
   gauge is a fixed-size inline-block, so cap the whole component and let the
   svg scale down inside it. */
.kit-page__row > .kit-gauge {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 100%;
  inline-size: min(160px, 100%);
  block-size: auto;
  aspect-ratio: 1;
  /* The rotated svg's bounding box is wider than the circle it draws, so it
     is clipped to the gauge box instead of widening the page. */
  overflow: hidden;
  border-radius: var(--radius-md);
}
.kit-page__row > .kit-gauge svg {
  inline-size: 100%;
  block-size: auto;
  max-width: 100%;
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

