<template>
  <div class="overview">
    <section class="hero">
      <div class="hero__text">
        <KitBadge
          tone="accent"
          uppercase
        >
          {{ t('home.eyebrow') }}
        </KitBadge>
        <h1 tabindex="-1">
          {{ t('home.title') }}
        </h1>
        <p class="hero__lead">
          {{ t('home.lead') }}
        </p>
        <div class="hero__cta">
          <KitButton
            variant="primary"
            size="lg"
            @click="startOrContinue"
          >
            <Play :size="18" />
            {{ primaryLabel }}
          </KitButton>
          <KitButton
            variant="secondary"
            size="lg"
            @click="scrollToGrid"
          >
            {{ t('home.chooseTest') }}
          </KitButton>
          <KitButton
            v-if="hasProgress"
            variant="ghost"
            size="lg"
            @click="openResetDialog"
          >
            {{ t('home.startOver') }}
          </KitButton>
        </div>
      </div>
      <div
        class="hero__visual"
        aria-hidden="true"
      >
        <KitCard
          tone="raised"
          padding="lg"
        >
          <div class="instrument">
            <div class="instrument__gauge">
              <KitGauge
                :value="scoreValue"
                :min="0"
                :max="100"
                label="Health"
                :size="160"
              />
            </div>
            <div class="instrument__traces">
              <KitSparkline
                v-for="(vals, i) in traces"
                :key="i"
                :values="vals"
                :width="120"
                :height="32"
              />
            </div>
            <div class="instrument__chips">
              <KitMetric
                label="Tests"
                :value="moduleCount"
                size="sm"
              />
              <KitMetric
                label="Time"
                :value="totalTime"
                unit="min"
                size="sm"
              />
            </div>
          </div>
        </KitCard>
      </div>
    </section>

    <section
      class="trust-row"
      aria-label="Trust"
    >
      <div class="trust-row__item">
        <ShieldCheck :size="18" />
        <span>{{ t('home.trust.device') }}</span>
      </div>
      <div class="trust-row__item">
        <WifiOff :size="18" />
        <span>{{ t('home.trust.offline') }}</span>
      </div>
      <div class="trust-row__item">
        <Zap :size="18" />
        <span>{{ t('home.trust.noAccount') }}</span>
      </div>
    </section>

    <KitSection :title="t('home.deviceSection', 'Your device')">
      <div class="device-grid">
        <KitMetric
          v-for="d in deviceMetrics"
          :key="d.label"
          :label="d.label"
          :value="d.value"
        />
      </div>
      <KitCallout
        v-if="!secureContext"
        tone="warning"
        :title="t('capability.state.insecure-context')"
      >
        {{ t('capability.help.insecure-context') }}
      </KitCallout>
    </KitSection>

    <KitSection
      id="all-tests"
      :title="t('home.allTests', 'All tests')"
    >
      <KitSegmented
        v-model="filter"
        :options="filterOptions"
        :label="t('home.filter', 'Filter')"
      />
      <div class="test-grid">
        <router-link
          v-for="m in filteredModules"
          :key="m.id"
          :to="`/test/${m.id}`"
          class="test-card"
        >
          <div class="test-card__top">
            <span class="test-card__icon-tile">
              <component
                :is="m.icon"
                :size="20"
              />
            </span>
            <KitStatusBadge :status="status(m.id)" />
          </div>
          <h3 class="overview__title">{{ t(m.titleKey) }}</h3>
          <p class="test-card__desc">
            {{ usable(m) ? t(m.descriptionKey) : t('capability.help.' + moduleState(m)) }}
          </p>
          <div class="test-card__bottom">
            <KitBadge
              :tone="capBadgeTone(m)"
              size="sm"
            >
              {{ capBadgeLabel(m) }}
            </KitBadge>
            <span class="test-card__estimate">~{{ m.estimatedSeconds ?? 45 }} s</span>
          </div>
        </router-link>
      </div>
    </KitSection>

    <footer class="home-footer">
      <p>{{ t('home.footer.tagline') }}</p>
      <div class="home-footer__links">
        <a
          href="https://github.com/oemasync/pc-test-online"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ t('header.source', 'Source') }}
        </a>
        <a
          href="https://buymeacoffee.com/omiinaya"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ t('header.coffee', 'Buy me a coffee') }}
        </a>
        <span class="home-footer__version">v{{ version }}</span>
        <span>{{ t('home.footer.privacy') }}</span>
      </div>
    </footer>

    <div
      v-if="resetDialogOpen"
      class="reset-dialog-overlay"
      @click="resetDialogOpen = false"
    />
    <div
      v-if="resetDialogOpen"
      class="reset-dialog"
      role="dialog"
      aria-modal="true"
      aria-label="Start over"
    >
      <KitCard padding="lg">
        <h2>{{ t('home.startOverConfirmTitle') }}</h2>
        <p>{{ t('home.startOverConfirmBody') }}</p>
        <div class="reset-dialog__actions">
          <KitButton
            variant="danger"
            @click="confirmReset"
          >
            {{ t('home.startOver') }}
          </KitButton>
          <KitButton
            variant="ghost"
            @click="resetDialogOpen = false"
          >
            {{ t('buttons.cancel') }}
          </KitButton>
        </div>
      </KitCard>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { getTestModules } from '@/core/registry'
import type { TestModule } from '@/core/types'
import { getStatus, reset, progress } from '@/core/results'
import { useCapabilities } from '@/ui/shell/useCapabilities'
import { useGuided } from '@/ui/shell/useGuided'
import { computeScore } from '@/core/score'
import { getAllResults } from '@/core/results'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCard from '@/ui/kit/KitCard.vue'
import KitBadge from '@/ui/kit/KitBadge.vue'
import KitSection from '@/ui/kit/KitSection.vue'
import KitSegmented from '@/ui/kit/KitSegmented.vue'
import KitMetric from '@/ui/kit/KitMetric.vue'
import KitGauge from '@/ui/kit/KitGauge.vue'
import KitSparkline from '@/ui/kit/KitSparkline.vue'
import KitStatusBadge from '@/ui/kit/KitStatusBadge.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import { Play, ShieldCheck, WifiOff, Zap } from 'lucide-vue-next'
import pkg from '../../package.json'

const { t } = useI18n()
const router = useRouter()
const modules = getTestModules()
const caps = useCapabilities()
const guided = useGuided()

const version = pkg.version
const secureContext = ref(typeof window !== 'undefined' ? window.isSecureContext : true)
const deviceMetrics = ref<{ label: string; value: string }[]>([])

const filter = ref('all')
const resetDialogOpen = ref(false)

const moduleCount = modules.length
const totalTime = Math.round(modules.reduce((s, m) => s + (m.estimatedSeconds ?? 45), 0) / 60)

function moduleState(m: TestModule): string {
  if (m.capability && caps.states.value) return caps.states.value[m.capability] ?? 'available'
  return (m.isSupported?.() ?? true) ? 'available' : 'unsupported'
}
function usable(m: TestModule): boolean {
  const st = moduleState(m)
  const supported = m.isSupported?.() ?? true
  return supported && (st === 'available' || st === 'needs-permission' || st === 'not-detected')
}

function status(id: string) { return getStatus(id) }

const hasProgress = computed(() => {
  const p = progress(modules.map((m) => m.id))
  return p.done > 0 && p.done < p.total
})

const primaryLabel = computed(() => {
  const p = progress(modules.map((m) => m.id))
  if (p.done > 0 && p.done < p.total) return t('home.continue', { done: p.done, total: p.total })
  return t('home.startFull')
})

const scoreValue = computed(() => {
  const s = computeScore(getAllResults(), modules.map((m) => m.id)).score
  return s ?? 0
})

// seeded pseudo-random traces
function seeded(seed: number): number[] {
  const out: number[] = []
  let x = seed
  for (let i = 0; i < 24; i++) {
    x = (x * 9301 + 49297) % 233280
    out.push(x / 233280)
  }
  return out
}
const traces = computed(() => [seeded(1), seeded(2), seeded(3)])

const filterOptions = computed(() => [
  { value: 'all', label: t('home.filterAll', 'All') },
  { value: 'input', label: t('categories.input') },
  { value: 'av', label: t('categories.av') },
  { value: 'display', label: t('categories.display') },
  { value: 'system', label: t('categories.system') },
  { value: 'performance', label: t('categories.performance') },
])

const filteredModules = computed(() => {
  if (filter.value === 'all') return modules
  return modules.filter((m) => (m.category ?? 'system') === filter.value)
})

function capBadgeTone(m: TestModule): 'success' | 'info' | 'neutral' | 'warning' | 'danger' {
  const st = moduleState(m)
  switch (st) {
    case 'available': return 'success'
    case 'needs-permission': return 'info'
    case 'not-detected': return 'neutral'
    case 'insecure-context': return 'warning'
    default: return 'danger'
  }
}
function capBadgeLabel(m: TestModule): string {
  const st = moduleState(m)
  switch (st) {
    case 'available': return t('capability.state.available')
    case 'needs-permission': return t('capability.state.needs-permission')
    case 'not-detected': return t('capability.state.not-detected')
    case 'insecure-context': return t('capability.state.insecure-context')
    case 'denied': return t('capability.state.denied')
    case 'unsupported': return t('capability.state.unsupported')
    default: return st
  }
}

function startOrContinue(): void {
  guided.start()
  const first = modules.find((m) => {
    const s = getStatus(m.id)
    return s !== 'passed' && s !== 'failed' && s !== 'skipped' && usable(m)
  }) ?? modules.find((m) => usable(m)) ?? modules[0]
  if (first) router.push(`/test/${first.id}`)
}

function scrollToGrid(): void {
  const el = document.getElementById('all-tests')
  if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' })
}

function openResetDialog(): void { resetDialogOpen.value = true }
function confirmReset(): void {
  reset()
  resetDialogOpen.value = false
  guided.stop()
}

onMounted(async () => {
  void caps.refresh()
  try {
    const { getEnvironment } = await import('@/core/environment')
    const env = await getEnvironment()
    secureContext.value = env.secureContext
    deviceMetrics.value = [
      { label: t('home.device.browser', 'Browser'), value: `${env.browser.name} ${env.browser.version}` },
      { label: t('home.device.os', 'OS'), value: `${env.os.name} ${env.os.version}` },
      { label: t('home.device.screen', 'Screen'), value: `${env.screen.width}×${env.screen.height} @${env.screen.dpr}x` },
      { label: t('home.device.cores', 'CPU threads'), value: env.cores != null ? String(env.cores) : '—' },
      { label: t('home.device.memory', 'Memory'), value: env.memoryGb != null ? `${env.memoryGb} GB` : t('home.device.notReported', 'Not reported') },
      { label: t('home.device.touch', 'Touch points'), value: String(env.touchPoints) },
    ]
  } catch {
    // ignore
  }
})
</script>

<style scoped>
.overview { display: flex; flex-direction: column; gap: var(--sp-12); width: 100%; }
.hero {
  display: grid; grid-template-columns: 1fr; gap: var(--sp-8);
  align-items: center;
}
@media (min-width: 1100px) {
  .hero { grid-template-columns: 1.1fr 0.9fr; }
}
.hero__text { display: flex; flex-direction: column; gap: var(--sp-4); }
.hero h1 {
  margin: 0; font-family: var(--font-display); font-weight: 700;
  font-size: var(--fs-5xl); line-height: var(--lh-tight); letter-spacing: var(--ls-tight);
  max-width: 14ch;
}
.hero__lead { font-size: var(--fs-xl); color: var(--color-text-2); max-width: 56ch; margin: 0; }
.hero__cta { display: flex; gap: var(--sp-3); flex-wrap: wrap; }
.hero__visual { width: 100%; }
.hero__visual :deep(.kit-gauge__label),
.hero__visual :deep(.kit-gauge__value),
.hero__visual :deep(.kit-metric__label),
.hero__visual :deep(.kit-metric__value),
.hero__visual :deep(.kit-metric__unit) { color: var(--color-text-2); }
.instrument { display: flex; flex-direction: column; gap: var(--sp-4); }
.instrument__gauge { display: flex; justify-content: center; }
.instrument__traces { display: flex; flex-direction: column; gap: var(--sp-2); align-items: center; }
.instrument__chips { display: flex; gap: var(--sp-3); justify-content: center; }

.trust-row {
  display: flex; gap: var(--sp-6); flex-wrap: wrap; justify-content: center;
  padding: var(--sp-4) 0; border-top: 1px solid var(--color-border); border-bottom: 1px solid var(--color-border);
}
.trust-row__item { display: flex; align-items: center; gap: var(--sp-2); color: var(--color-text-2); font-size: var(--fs-sm); }

.device-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: var(--sp-3);
}

.test-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: var(--sp-4);
}
.test-card {
  display: flex; flex-direction: column; gap: var(--sp-3);
  padding: var(--sp-4); border: 1px solid var(--color-border);
  border-radius: var(--radius-lg); background: var(--color-surface-1);
  text-decoration: none; color: inherit;
  transition: transform var(--dur-2) var(--ease-out), box-shadow var(--dur-2) var(--ease-out), border-color var(--dur-2) var(--ease-out);
}
.test-card:hover { transform: translateY(-2px); box-shadow: var(--shadow-2); border-color: var(--color-border-strong); }
.test-card__top { display: flex; align-items: center; justify-content: space-between; }
.test-card__icon-tile {
  width: 44px; height: 44px; display: inline-flex; align-items: center; justify-content: center;
  background: var(--color-accent-soft); color: var(--color-accent-text);
  border-radius: var(--radius-md);
}
.test-card--unusable .test-card__icon-tile { background: var(--color-surface-2); color: var(--color-text-3); }
.overview__title { margin: 0; font-size: var(--fs-lg); font-weight: 600; }
.test-card__desc {
  margin: 0; font-size: var(--fs-sm); color: var(--color-text-2);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.test-card__bottom { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-2); }
.test-card__estimate { font-family: var(--font-mono); font-size: var(--fs-xs); color: var(--color-text-3); }

.home-footer {
  display: flex; flex-direction: column; gap: var(--sp-3);
  padding-top: var(--sp-6); border-top: 1px solid var(--color-border);
  font-size: var(--fs-sm); color: var(--color-text-3);
}
.home-footer__links { display: flex; gap: var(--sp-4); flex-wrap: wrap; align-items: center; }
.home-footer__links a { color: var(--color-accent-text); text-decoration: none; }
.home-footer__version { font-family: var(--font-mono); }

.reset-dialog-overlay { position: fixed; inset: 0; background: var(--color-overlay); z-index: var(--z-overlay); }
.reset-dialog { position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: var(--z-toast); width: min(90vw, 420px); }
.reset-dialog__actions { display: flex; gap: var(--sp-2); margin-top: var(--sp-4); }
</style>
EOF