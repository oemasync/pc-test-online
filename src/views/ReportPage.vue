<template>
  <div class="report-page">
    <header class="report-page__header">
      <p class="report-page__eyebrow">
        {{ t('report.eyebrow') }}
      </p>
      <h1 tabindex="-1">
        {{ t('report.title') }}
      </h1>
      <p
        v-if="currentReport"
        class="report-page__date"
      >
        {{ formatDate(currentReport.createdAt) }}
      </p>
      <div class="report-page__actions">
        <KitButton
          variant="primary"
          @click="downloadReport"
        >
          <FileDown :size="16" /> {{ t('report.download') }}
        </KitButton>
        <KitButton
          variant="secondary"
          @click="shareLink"
        >
          <Link2 :size="16" /> {{ t('report.share') }}
        </KitButton>
        <KitButton
          variant="secondary"
          @click="exportJson"
        >
          <Braces :size="16" /> {{ t('report.exportJson') }}
        </KitButton>
        <KitButton
          variant="ghost"
          @click="printReport"
        >
          <Printer :size="16" /> {{ t('report.print') }}
        </KitButton>
        <KitButton
          variant="ghost"
          @click="saveHistory"
        >
          <History :size="16" /> {{ t('report.saveHistory') }}
        </KitButton>
        <KitButton
          variant="danger"
          @click="openResetDialog"
        >
          <RotateCcw :size="16" /> {{ t('home.startOver') }}
        </KitButton>
      </div>
      <div
        v-if="shareUrlValue"
        class="report-page__share-url"
      >
        <input
          type="text"
          readonly
          :value="shareUrlValue"
        >
        <KitButton
          size="sm"
          @click="copyShareUrl"
        >
          {{ t('buttons.copy') }}
        </KitButton>
      </div>
    </header>

    <KitCallout
      v-if="sharedMode"
      tone="info"
    >
      {{ t('report.sharedBanner') }}
      <template #actions>
        <KitButton
          variant="primary"
          to="/"
        >
          {{ t('report.runOwn') }}
        </KitButton>
      </template>
    </KitCallout>
    <KitCallout
      v-if="sharedError"
      tone="danger"
    >
      {{ t('report.sharedInvalid') }}
    </KitCallout>

    <section
      v-if="currentReport"
      class="report-page__score"
    >
      <KitCard
        tone="raised"
        padding="lg"
      >
        <div class="score-hero">
          <KitGauge
            :value="currentReport.score.score ?? 0"
            :min="0"
            :max="100"
            :size="220"
            :label="t('score.title')"
            :zones="scoreZones"
          />
          <div class="score-hero__text">
            <p
              v-if="currentReport.score.score === null"
              class="score-hero__nodata"
            >
              {{ t('score.noData') }}
              <KitButton
                variant="primary"
                to="/"
              >
                {{ t('home.startFull') }}
              </KitButton>
            </p>
            <template v-else>
              <div class="score-hero__grade">
                {{ currentReport.score.grade }}
              </div>
              <p class="score-hero__summary">
                {{ t('score.summary', {
                  passed: currentReport.score.passed,
                  failed: currentReport.score.failed,
                  skipped: currentReport.score.skipped,
                  untested: currentReport.score.untested,
                }) }}
              </p>
            </template>
          </div>
        </div>
      </KitCard>
    </section>

    <section
      v-if="currentReport"
      class="report-page__results"
    >
      <p
        v-if="concludedResults.length === 0"
        class="report-page__empty"
      >
        {{ t('summary.empty') }}
      </p>
      <div class="results-grid">
        <KitCard
          v-for="r in concludedResults"
          :key="r.id"
          padding="md"
        >
          <div class="result-card">
            <div class="result-card__top">
              <span class="result-card__icon-tile">
                <component
                  :is="moduleIcon(r.id)"
                  :size="20"
                />
              </span>
              <div class="result-card__title">
                <h3>{{ t(r.titleKey) }}</h3>
                <KitStatusBadge :status="r.status" />
              </div>
              <span class="result-card__time">{{ formatMs(r.activeMs ?? r.durationMs ?? 0) }}</span>
            </div>
            <KitStatGrid
              v-if="r.metrics && r.metrics.length"
              :min-width="120"
            >
              <KitMetric
                v-for="m in r.metrics"
                :key="m.key"
                :label="t(m.labelKey)"
                :value="typeof m.value === 'boolean' ? String(m.value) : (m.value as string | number | null)"
                :unit="m.unit"
                :tone="metricTone(m.tone)"
                size="sm"
              />
            </KitStatGrid>
            <KitCallout
              v-if="r.note"
              tone="danger"
            >
              {{ r.note }}
            </KitCallout>
            <div class="result-card__actions">
              <router-link
                :to="`/test/${r.id}`"
                class="result-card__open"
              >
                {{ t('report.openTest') }}
              </router-link>
            </div>
          </div>
        </KitCard>
      </div>

      <KitCard
        v-if="pendingModules.length"
        padding="md"
        class="pending-card"
      >
        <h3>{{ t('report.notRun') }}</h3>
        <ul class="pending-list">
          <li
            v-for="m in pendingModules"
            :key="m.id"
          >
            <router-link :to="`/test/${m.id}`">{{ t(m.titleKey) }}</router-link>
          </li>
        </ul>
      </KitCard>
    </section>

    <section
      v-if="currentReport && deltas.length"
      class="report-page__compare"
    >
      <KitCard padding="md">
        <h3>{{ t('report.compare') }}</h3>
        <ul class="delta-list">
          <li
            v-for="d in deltas"
            :key="d.id + d.key"
            class="delta-list__item"
          >
            <span>{{ moduleTitle(d.id) }} · {{ metricLabel(d.id, d.key) }}</span>
            <span class="delta-list__values">
              <TrendingDown
                v-if="d.current < d.previous"
                :size="14"
                class="tone-danger"
              />
              <TrendingUp
                v-else
                :size="14"
                class="tone-success"
              />
              {{ d.previous }} → {{ d.current }}
            </span>
          </li>
        </ul>
      </KitCard>
    </section>

    <section class="report-page__history">
      <KitCard padding="md">
        <div class="history-header">
          <h3>{{ t('report.history') }}</h3>
          <KitButton
            variant="ghost"
            size="sm"
            @click="clearHistory"
          >
            {{ t('report.clearHistory') }}
          </KitButton>
        </div>
        <ul class="history-list">
          <li
            v-for="e in historyEntries"
            :key="e.id"
            class="history-list__item"
          >
            <span>{{ formatDate(e.savedAt) }}</span>
            <span class="history-score">{{ scoreLabel(e.score.score) }}</span>
            <span>{{ e.environment?.browser.name }} · {{ e.environment?.os.name }}</span>
            <button
              type="button"
              class="history-list__remove"
              aria-label="Remove"
              @click="removeHistory(e.id)"
            >
              <X :size="14" />
            </button>
          </li>
        </ul>
        <p
          v-if="historyEntries.length === 0"
          class="history-empty"
        >
          {{ t('report.noHistory') }}
        </p>
      </KitCard>
    </section>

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
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { getTestModules } from '@/core/registry'
import type { ReportV2 } from '@/core/report'
import type { HistoryEntry } from '@/core/history'
import type { Metric } from '@/core/types'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCard from '@/ui/kit/KitCard.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import KitGauge from '@/ui/kit/KitGauge.vue'
import KitMetric from '@/ui/kit/KitMetric.vue'
import KitStatGrid from '@/ui/kit/KitStatGrid.vue'
import type { Component } from 'vue'
import KitStatusBadge from '@/ui/kit/KitStatusBadge.vue'
import { FileDown, Link2, Braces, Printer, History, RotateCcw, X, TrendingUp, TrendingDown } from 'lucide-vue-next'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const modules = getTestModules()

const report = ref<ReportV2 | null>(null)
const sharedReport = ref<ReportV2 | null>(null)
const sharedError = ref(false)
const shareUrlValue = ref('')
const historyEntries = ref<HistoryEntry[]>([])
const resetDialogOpen = ref(false)
const deltas = ref<Array<{ id: string; key: string; previous: number; current: number }>>([])

const sharedMode = computed(() => (route.hash || (typeof window !== 'undefined' ? window.location.hash : '')).startsWith('#r='))

const currentReport = computed(() => sharedReport.value ?? report.value)

const concludedResults = computed(() => {
  if (!currentReport.value) return []
  return currentReport.value.results.filter((r) => r.status !== 'pending')
})

const pendingModules = computed(() => {
  if (!currentReport.value) return []
  const ids = currentReport.value.results.filter((r) => r.status === 'pending').map((r) => r.id)
  return modules.filter((m) => ids.includes(m.id))
})

const scoreZones = [
  { from: 0, to: 59, tone: 'danger' as const },
  { from: 60, to: 89, tone: 'warning' as const },
  { from: 90, to: 100, tone: 'success' as const },
]

function moduleIcon(id: string): Component | null {
  return modules.find((m) => m.id === id)?.icon ?? null
}
function moduleTitle(id: string) {
  const m = modules.find((m) => m.id === id)
  return m ? t(m.titleKey) : id
}
function metricLabel(id: string, key: string): string {
  const r = currentReport.value?.results.find((x) => x.id === id)
  const m = r?.metrics?.find((x) => x.key === key)
  return m ? t(m.labelKey) : key
}

function metricTone(tone?: Metric['tone']): 'default' | 'accent' | 'success' | 'warning' | 'danger' {
  switch (tone) {
    case 'success': return 'success'
    case 'warning': return 'warning'
    case 'danger': return 'danger'
    case 'info': return 'accent'
    default: return 'default'
  }
}

function formatMs(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
  } catch {
    return iso
  }
}

function scoreLabel(score: number | null): string {
  if (score === null) return t('score.noData')
  return String(score)
}

async function loadHistory() {
  const { listHistory, compareWithPrevious } = await import('@/core/history')
  historyEntries.value = listHistory()
  if (currentReport.value && !sharedMode.value) {
    deltas.value = compareWithPrevious(currentReport.value as ReportV2).map((d) => ({
      id: d.id,
      key: d.key,
      previous: d.previous as number,
      current: d.current as number,
    }))
  }
}

async function downloadReport() {
  const r = currentReport.value
  if (!r) return
  const { downloadHtmlReport } = await import('@/core/htmlReport')
  downloadHtmlReport(r, (k, p) => t(k, p ?? {}), locale.value)
}

async function shareLink() {
  const r = currentReport.value
  if (!r) return
  try {
    const { encodeShare, shareUrl } = await import('@/core/share')
    const payload = await encodeShare(r)
    const url = shareUrl(payload)
    await navigator.clipboard.writeText(url)
    shareUrlValue.value = ''
    const { showToast } = await import('@/ui/toast')
    showToast(t('report.linkCopied'))
  } catch {
    const { encodeShare, shareUrl } = await import('@/core/share')
    const payload = await encodeShare(r)
    shareUrlValue.value = shareUrl(payload)
  }
}

async function copyShareUrl() {
  try {
    await navigator.clipboard.writeText(shareUrlValue.value)
    const { showToast } = await import('@/ui/toast')
    showToast(t('report.linkCopied'))
  } catch {
    // ignore
  }
}

async function exportJson() {
  const { exportJson } = await import('@/core/report')
  await exportJson()
}

function printReport() {
  window.print()
}

async function saveHistory() {
  const r = currentReport.value
  if (!r) return
  const { saveToHistory } = await import('@/core/history')
  saveToHistory(r)
  await loadHistory()
  const { showToast } = await import('@/ui/toast')
  showToast(t('report.saved'))
}

function openResetDialog() { resetDialogOpen.value = true }
async function confirmReset() {
  const { reset } = await import('@/core/results')
  reset()
  resetDialogOpen.value = false
  router.push('/')
}

async function removeHistory(id: string) {
  const { removeFromHistory } = await import('@/core/history')
  removeFromHistory(id)
  await loadHistory()
}

async function clearHistory() {
  const { clearHistory } = await import('@/core/history')
  clearHistory()
  await loadHistory()
}

async function loadFromHash() {
  const hash = window.location.hash
  if (hash.startsWith('#r=')) {
    sharedReport.value = null
    sharedError.value = false
    try {
      const { decodeShare } = await import('@/core/share')
      const r = await decodeShare(hash.slice(3))
      if (r) sharedReport.value = r
      else sharedError.value = true
    } catch {
      sharedError.value = true
    }
  } else {
    sharedReport.value = null
    sharedError.value = false
    const { buildReportV2 } = await import('@/core/report')
    report.value = await buildReportV2()
  }
}

onMounted(async () => {
  await loadFromHash()
  await loadHistory()
  window.addEventListener('hashchange', () => { void loadFromHash() })
})
</script>

<style scoped>
.report-page { display: flex; flex-direction: column; gap: var(--sp-6); width: 100%; }
.report-page__header { display: flex; flex-direction: column; gap: var(--sp-3); }
.report-page__eyebrow { font-size: var(--fs-sm); color: var(--color-text-3); text-transform: uppercase; letter-spacing: var(--ls-wide); margin: 0; }
.report-page__header h1 { margin: 0; font-family: var(--font-display); font-size: var(--fs-3xl); font-weight: 700; }
.report-page__date { color: var(--color-text-3); font-size: var(--fs-sm); margin: 0; }
.report-page__actions { display: flex; gap: var(--sp-2); flex-wrap: wrap; }
.report-page__share-url { display: flex; gap: var(--sp-2); }
.report-page__share-url input { flex: 1; padding: var(--sp-2); border: 1px solid var(--color-border); border-radius: var(--radius-sm); background: var(--color-surface-2); color: var(--color-text); font-family: var(--font-mono); font-size: var(--fs-sm); }

.score-hero { display: flex; flex-direction: column; align-items: center; gap: var(--sp-6); }
@media (min-width: 700px) { .score-hero { flex-direction: row; } }
.score-hero__text { flex: 1; display: flex; flex-direction: column; gap: var(--sp-3); align-items: center; }
@media (min-width: 700px) { .score-hero__text { align-items: flex-start; } }
.score-hero__grade { font-family: var(--font-display); font-size: var(--fs-4xl); font-weight: 700; color: var(--color-accent-text); }
.score-hero__summary { color: var(--color-text-2); margin: 0; }
.score-hero__nodata { display: flex; flex-direction: column; gap: var(--sp-3); color: var(--color-text-2); }

.results-grid {
  display: grid; grid-template-columns: 1fr; gap: var(--sp-4);
}
@media (min-width: 1100px) { .results-grid { grid-template-columns: 1fr 1fr; } }

.result-card { display: flex; flex-direction: column; gap: var(--sp-3); }
.result-card__top { display: flex; align-items: center; gap: var(--sp-3); }
.result-card__icon-tile {
  width: 40px; height: 40px; flex-shrink: 0;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--color-accent-soft); color: var(--color-accent-text);
  border-radius: var(--radius-md);
}
.result-card__title { flex: 1; display: flex; flex-direction: column; gap: var(--sp-1); }
.result-card__title h3 { margin: 0; font-size: var(--fs-md); font-weight: 600; }
.result-card__time { font-family: var(--font-mono); font-size: var(--fs-sm); color: var(--color-text-3); }
.result-card__actions { display: flex; justify-content: flex-end; }
.result-card__open { color: var(--color-accent-text); text-decoration: none; font-size: var(--fs-sm); }

.pending-card { margin-top: var(--sp-4); }
.pending-list { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: var(--sp-2); }
.pending-list a { color: var(--color-accent-text); text-decoration: none; font-size: var(--fs-sm); }

.delta-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: var(--sp-2); }
.delta-list__item { display: flex; justify-content: space-between; gap: var(--sp-3); font-size: var(--fs-sm); }
.delta-list__values { display: flex; align-items: center; gap: var(--sp-2); font-family: var(--font-mono); }
.tone-success { color: var(--color-success); }
.tone-danger { color: var(--color-danger); }

.history-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--sp-3); }
.history-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: var(--sp-2); }
.history-list__item { display: flex; align-items: center; gap: var(--sp-3); font-size: var(--fs-sm); flex-wrap: wrap; }
.history-list__remove { border: none; background: transparent; color: var(--color-text-3); cursor: pointer; }
.history-empty { color: var(--color-text-3); font-size: var(--fs-sm); margin: 0; }
.history-score { font-family: var(--font-mono); }

.reset-dialog-overlay { position: fixed; inset: 0; background: var(--color-overlay); z-index: var(--z-overlay); }
.reset-dialog { position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: var(--z-toast); width: min(90vw, 420px); }
.reset-dialog__actions { display: flex; gap: var(--sp-2); margin-top: var(--sp-4); }

@media print {
  .topbar, .rail, .drawer, .drawer-overlay, .toast-host, .report-page__actions, .reset-dialog, .reset-dialog-overlay { display: none !important; }
  .report-page { background: #fff; color: #000; }
}
</style>
