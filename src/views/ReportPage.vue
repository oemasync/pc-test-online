<template>
  <div ref="reportRoot" class="report-page">
    <header class="report-page__header">
      <div class="report-page__head-text">
        <h1 tabindex="-1" class="report-page__title">
          <!-- M3: the title names the device the report actually checked -->
          {{ t(reportTitleKey(reportProfile)) }}
        </h1>
        <p v-if="currentReport" class="report-page__date">
          {{ formatDate(currentReport.createdAt) }}
          <span class="report-page__profile">{{
            t('report.profileLabel', { profile: t(profileLabelKey(reportProfile)) })
          }}</span>
        </p>
      </div>
      <div class="report-page__actions" data-export="omit">
        <KitButton
          variant="primary"
          data-testid="report-download"
          :disabled="!hasResults"
          @click="downloadReport"
        >
          <template #leading>
            <FileDown :size="15" />
          </template>
          {{ t('report.download') }}
        </KitButton>
        <KitButton
          variant="secondary"
          data-testid="report-share"
          :disabled="!hasResults"
          @click="shareLink"
        >
          <template #leading>
            <Link2 :size="15" />
          </template>
          {{ t('report.share') }}
        </KitButton>
        <!-- Secondary actions live behind one More menu: the header keeps two
             primary actions and never wraps into ragged rows at 390px. -->
        <div ref="moreRef" class="report-page__more">
          <KitButton
            variant="secondary"
            data-testid="report-more"
            :aria-expanded="moreOpen"
            aria-haspopup="menu"
            @click="toggleMore"
          >
            <template #leading>
              <Ellipsis :size="15" />
            </template>
            {{ t('report.more') }}
          </KitButton>
          <div
            v-if="moreOpen"
            class="report-page__menu surface"
            role="menu"
            :aria-label="t('report.more')"
            @keydown="onMoreKeydown"
          >
            <button
              type="button"
              class="report-page__menu-item"
              role="menuitem"
              data-testid="report-export"
              :disabled="!hasResults"
              @click="runFromMenu(exportJson)"
            >
              <Braces :size="15" aria-hidden="true" />{{ t('report.exportJson') }}
            </button>
            <button
              type="button"
              class="report-page__menu-item"
              role="menuitem"
              :disabled="!hasResults"
              @click="runFromMenu(printReport)"
            >
              <Printer :size="15" aria-hidden="true" />{{ t('report.print') }}
            </button>
            <button
              type="button"
              class="report-page__menu-item"
              role="menuitem"
              :disabled="!hasResults"
              @click="runFromMenu(saveHistory)"
            >
              <History :size="15" aria-hidden="true" />{{ t('report.saveHistory') }}
            </button>
            <button
              type="button"
              class="report-page__menu-item report-page__menu-item--danger"
              role="menuitem"
              @click="runFromMenu(openResetDialog)"
            >
              <RotateCcw :size="15" aria-hidden="true" />{{ t('home.startOver') }}
            </button>
          </div>
        </div>
      </div>
      <div v-if="shareUrlValue" class="report-page__share-url" data-export="omit">
        <input type="text" readonly :value="shareUrlValue" />
        <KitButton size="sm" @click="copyShareUrl">
          {{ t('buttons.copy') }}
        </KitButton>
      </div>
    </header>

    <KitCallout v-if="sharedMode" tone="info" data-export="omit">
      {{ t('report.sharedBanner') }}
      <template #actions>
        <KitButton variant="primary" to="/">
          {{ t('report.runOwn') }}
        </KitButton>
      </template>
    </KitCallout>
    <KitCallout v-if="sharedError" tone="danger" data-export="omit">
      {{ t('report.sharedInvalid') }}
    </KitCallout>

    <section v-if="currentReport" class="report-page__score surface">
      <!-- R2: no score at all until a test concludes, so the ring reads "—" and
           stays empty rather than showing a 0 the user could read as a real
           score. KitGauge has no empty state and its styles are scoped to that
           component, so the unscored ring is drawn here with its own classes
           (reusing kit's class names would style nothing). -->
      <div v-if="currentReport.score.score === null" class="score-hero__gauge">
        <!-- role=img, not meter: a meter must carry aria-valuenow, and there is
             no value to report until a test concludes. -->
        <svg
          class="score-hero__gauge-svg"
          width="200"
          height="200"
          viewBox="0 0 200 200"
          :aria-label="t('score.noScore')"
        >
          <circle
            class="score-hero__gauge-track"
            cx="100"
            cy="100"
            r="91"
            stroke-width="10"
            fill="none"
          />
        </svg>
        <div class="score-hero__gauge-center">
          <span class="score-hero__gauge-value">—</span>
          <span class="score-hero__gauge-label">{{ t('score.title') }}</span>
        </div>
      </div>
      <KitGauge
        v-else
        :value="currentReport.score.score"
        :min="0"
        :max="100"
        :size="200"
        :label="t('score.title')"
        :zones="scoreZones"
      />
      <div class="score-hero__text">
        <!-- "—" until a test has actually concluded, the same as home. -->
        <!-- The em dash lives in the ring; repeating it here showed the empty
             score twice. The sentence alone carries the state. -->
        <p v-if="currentReport.score.score === null" class="score-hero__nodata">
          {{ t('score.noData') }}
        </p>
        <template v-else>
          <div
            class="score-hero__grade"
            :class="{ 'text-gradient': currentReport.score.grade === 'A' }"
            :style="gradeStyle"
          >
            {{ currentReport.score.grade }}
          </div>
          <p class="score-hero__summary">
            {{
              t('score.summary', {
                passed: currentReport.score.passed,
                failed: currentReport.score.failed,
                skipped: currentReport.score.skipped,
                untested: currentReport.score.untested,
              })
            }}
          </p>
          <div class="counter-strip">
            <div v-for="cell in counterCells" :key="cell.label" class="counter-strip__cell">
              <span class="counter-strip__num" :style="{ color: cell.color }">{{
                cell.value
              }}</span>
              <span class="counter-strip__label">{{ cell.label }}</span>
            </div>
          </div>
        </template>
      </div>
    </section>

    <!-- F3: the report body is built from an async chunk, so while it is in
         flight the two boxes are held open by an empty placeholder. Without this
         the body inserts above the history section and pushes it down. The gate
         is bodyLoading, not just !currentReport: a shared link that fails to
         decode, or a buildReportV2() rejection, leaves currentReport null for
         good and must not leave ~540px of empty boxes behind. -->
    <section
      v-if="bodyLoading && !currentReport"
      class="report-page__body-pending report-page__body-pending--score surface"
      aria-hidden="true"
    />
    <section v-if="currentReport" class="report-page__results">
      <!-- One empty state, and only when nothing has been concluded: it replaces
           both the old bare sentence and the duplicate "Not run yet" card. -->
      <KitEmptyState
        v-if="concludedResults.length === 0"
        class="report-page__empty"
        :icon="ClipboardList"
        :title="t('report.emptyTitle')"
        :body="t('report.emptyBody')"
      >
        <template #actions>
          <KitButton variant="primary" to="/" data-export="omit">
            {{ t('home.startFull') }}
          </KitButton>
        </template>
      </KitEmptyState>
      <div class="results-grid">
        <article v-for="r in concludedResults" :key="r.id" class="surface worker">
          <header class="worker__head">
            <span class="worker__icon">
              <component :is="moduleIcon(r.id)" :size="13" aria-hidden="true" />
            </span>
            <h3 class="worker__title">
              {{ t(r.titleKey) }}
            </h3>
            <KitStatusBadge :status="r.status" />
            <span class="worker__time">{{ formatMs(r.activeMs ?? r.durationMs ?? 0) }}</span>
          </header>
          <div v-if="r.metrics && r.metrics.length" class="worker__body">
            <dl class="readings">
              <div v-for="m in r.metrics" :key="m.key" class="readings__row">
                <dt class="readings__label">
                  {{ t(m.labelKey) }}
                </dt>
                <dd class="readings__value" :style="{ color: toneColor(m.tone) }">
                  {{ metricText(m) }}<span v-if="m.unit" class="readings__unit">{{ m.unit }}</span>
                </dd>
              </div>
            </dl>
          </div>
          <!-- Details: the same key/value list the HTML export carries. -->
          <div v-if="detailRows(r).length" class="worker__body worker__body--details">
            <h4 class="worker__details-title">
              {{ t('report.detailsTitle') }}
            </h4>
            <dl class="readings readings--details">
              <div v-for="d in detailRows(r)" :key="d.key" class="readings__row">
                <dt class="readings__label">
                  {{ d.label }}
                </dt>
                <dd class="readings__value">
                  {{ d.value }}
                </dd>
              </div>
            </dl>
          </div>
          <!-- The failure note stands alone: a failed test may have no metrics at all. -->
          <div v-if="r.note" class="worker__note">
            <KitCallout tone="danger">
              {{ r.note }}
            </KitCallout>
          </div>
          <footer class="worker__foot" data-export="omit">
            <router-link :to="`/test/${r.id}`" class="worker__open">
              {{ t('report.openTest') }} →
            </router-link>
          </footer>
        </article>
      </div>
    </section>

    <section v-if="currentReport && deltas.length" class="report-page__compare">
      <div class="section-head">
        <h2 class="section-title">
          {{ t('report.compare') }}
          <span class="count">{{ deltas.length }}</span>
        </h2>
      </div>
      <div class="surface table">
        <div v-for="d in deltas" :key="d.id + d.key" class="table__row">
          <span class="table__label">{{ moduleTitle(d.id) }} · {{ metricLabel(d.id, d.key) }}</span>
          <span class="table__value">{{ d.previous }} → {{ d.current }}</span>
          <span
            class="table__delta"
            :style="{
              color: d.current > d.previous ? 'var(--color-success)' : 'var(--color-danger)',
            }"
          >
            <TrendingDown v-if="d.current < d.previous" :size="14" aria-hidden="true" />
            <TrendingUp v-else :size="14" aria-hidden="true" />
          </span>
        </div>
      </div>
    </section>

    <section
      v-if="bodyLoading && !currentReport"
      class="report-page__body-pending report-page__body-pending--results"
      aria-hidden="true"
    />
    <section v-if="historyEntries.length > 0" class="report-page__history">
      <div class="section-head">
        <h2 class="section-title">
          {{ t('report.history') }}
          <span class="count">{{ historyEntries.length }}</span>
        </h2>
        <!-- Nothing to clear until something is saved. -->
        <KitButton
          v-if="historyEntries.length > 0"
          variant="ghost"
          size="sm"
          class="section-head__action"
          data-export="omit"
          @click="clearHistory"
        >
          {{ t('report.clearHistory') }}
        </KitButton>
      </div>
      <div class="surface table">
        <div v-for="e in historyEntries" :key="e.id" class="table__row table__row--history">
          <span class="table__label"
            >{{ formatDate(e.savedAt) }}
            <!-- M1: the profile is stored on the entry, so the row says which
                 check produced the score. -->
            <span class="table__profile">{{
              e.profile ? t('report.profileLabel', { profile: t(profileLabelKey(e.profile)) }) : ''
            }}</span>
          </span>
          <span class="table__value">{{ scoreLabel(e.score.score) }}</span>
          <span class="table__meta"
            >{{ e.environment?.browser.name }} · {{ e.environment?.os.name }}</span
          >
          <span class="table__delta table__grade" :style="{ color: gradeColor(e.score.grade) }">{{
            e.score.grade ?? '—'
          }}</span>
          <button
            type="button"
            class="table__remove"
            data-export="omit"
            :aria-label="t('report.removeHistory')"
            @click="removeHistory(e.id)"
          >
            <X :size="14" />
          </button>
        </div>
      </div>
    </section>

    <div
      v-if="resetDialogOpen"
      class="reset-dialog-overlay"
      data-export="omit"
      @click="closeResetDialog"
    />
    <dialog
      v-if="resetDialogOpen"
      ref="resetDialogRef"
      data-export="omit"
      class="reset-dialog surface"
      aria-modal="true"
      :aria-label="t('home.startOverConfirmTitle')"
      @keydown="onResetDialogKeydown"
    >
      <h2 class="reset-dialog__title">
        {{ t('home.startOverConfirmTitle') }}
      </h2>
      <p class="reset-dialog__copy">
        {{ t('home.startOverConfirmBody') }}
      </p>
      <div class="reset-dialog__actions">
        <KitButton variant="danger" @click="confirmReset">
          {{ t('home.startOver') }}
        </KitButton>
        <KitButton variant="ghost" @click="closeResetDialog">
          {{ t('buttons.cancel') }}
        </KitButton>
      </div>
    </dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import pkg from '../../package.json'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { getTestModules } from '@/core/registry'
import { flowFor } from '@/core/order'
import {
  profileLabelKey,
  reportExportTitleKey,
  reportTitleKey,
  useDeviceProfile,
} from '@/ui/shell/useDeviceProfile'
import type { ReportV2 } from '@/core/report'
import type { HistoryEntry } from '@/core/history'
import type { DeviceProfile, Metric, TestResult } from '@/core/types'
// The details cap lives in its own module so the page does not statically
// import htmlReport (that would defeat the dynamic import below and pull the
// whole exporter into the main chunk).
import { MAX_DETAIL_ROWS, detailLabel, detailValueText } from '@/core/reportDetails'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import KitEmptyState from '@/ui/kit/KitEmptyState.vue'
import KitGauge from '@/ui/kit/KitGauge.vue'
import type { Component } from 'vue'
import KitStatusBadge from '@/ui/kit/KitStatusBadge.vue'
import {
  FileDown,
  Link2,
  Braces,
  Printer,
  History,
  RotateCcw,
  X,
  TrendingUp,
  TrendingDown,
  ClipboardList,
  Ellipsis,
} from 'lucide-vue-next'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
// M1: the report is built for the active profile.
const { profile } = useDeviceProfile()
// M1: the report renders the report's own profile flow — an extra never appears
// here, in the totals or in the score.
const reportProfile = computed<DeviceProfile>(() => currentReport.value?.profile ?? 'desktop')
const modules = computed(() => flowFor(reportProfile.value, getTestModules(reportProfile.value)))

const report = ref<ReportV2 | null>(null)
const sharedReport = ref<ReportV2 | null>(null)
const sharedError = ref(false)
const shareUrlValue = ref('')
const historyEntries = ref<HistoryEntry[]>([])
// F3: the history section is rendered only after the history chunk resolves, so
// it is marked not-ready until then and holds its final box meanwhile — the
// section used to insert below the fold and shift the page (CLS 0.1379).
// True from the first render until loadFromHash() settles, so the placeholders
// below only show while the body is genuinely on its way.
const bodyLoading = ref(true)
// Started at setup, not in onMounted, so the fetch is in flight from the first
// render instead of after it.
const historyModule = import('@/core/history')
const resetDialogOpen = ref(false)
const resetDialogRef = ref<HTMLElement | null>(null)
const resetTrigger = ref<HTMLElement | null>(null)
const moreOpen = ref(false)
const moreRef = ref<HTMLElement | null>(null)
const APP_VERSION = pkg.version
// R2: the exporter clones this element, so the download is the real page.
const reportRoot = ref<HTMLElement | null>(null)
const moreTrigger = ref<HTMLElement | null>(null)

// The dialog is modal: focus moves in on open, is trapped while it is open and
// returns to the trigger on close (Esc, Cancel, the overlay or Start over).
watch(resetDialogOpen, (open) => {
  if (open) {
    nextTick(() => resetDialogRef.value?.querySelector<HTMLElement>('button')?.focus()).catch(
      () => undefined,
    )
    return
  }
  nextTick(() => resetTrigger.value?.focus()).catch(() => undefined)
})
const deltas = ref<Array<{ id: string; key: string; previous: number; current: number }>>([])

const sharedMode = computed(() =>
  (route.hash || (typeof window !== 'undefined' ? window.location.hash : '')).startsWith('#r='),
)

const currentReport = computed(() => sharedReport.value ?? report.value)

const concludedResults = computed(() => {
  if (!currentReport.value) return []
  return currentReport.value.results.filter((r) => r.status !== 'pending')
})

/** Anything at all to export, print or share: a concluded result. */
const hasResults = computed(() => concludedResults.value.length > 0)

/** Details rows for one card: whitelisted, capped, null/undefined/empty skipped. */
function detailRows(r: TestResult): Array<{ key: string; label: string; value: string }> {
  const entries = Object.entries(r.details ?? {})
  const out: Array<{ key: string; label: string; value: string }> = []
  for (const [key, value] of entries) {
    if (out.length >= MAX_DETAIL_ROWS) break
    if (value === null || value === undefined) continue
    if (typeof value === 'string' && value.trim() === '') continue
    out.push({
      key,
      label: detailLabel(key, (k) => t(k)),
      value: detailValueText(value, locale.value, (k) => t(k)),
    })
  }
  return out
}

const scoreZones = [
  { from: 0, to: 59, tone: 'danger' as const },
  { from: 60, to: 89, tone: 'warning' as const },
  { from: 90, to: 100, tone: 'success' as const },
]

const counterCells = computed(() => {
  const s = currentReport.value?.score
  if (!s) return []
  return [
    { label: t('shell.passed'), value: s.passed, color: 'var(--color-success)' },
    { label: t('shell.failed'), value: s.failed, color: 'var(--color-danger)' },
    { label: t('status.skipped'), value: s.skipped, color: 'var(--color-warning)' },
    { label: t('report.notRun'), value: s.untested, color: 'var(--color-text-3)' },
  ]
})

const gradeStyle = computed(() => {
  const grade = currentReport.value?.score.grade
  if (!grade || grade === 'A') return {}
  if (grade === 'B') return { color: 'var(--color-info)' }
  if (grade === 'C') return { color: 'var(--color-warning)' }
  return { color: 'var(--color-danger)' }
})

function gradeColor(grade: string | null): string {
  if (!grade) return 'var(--color-text-3)'
  if (grade.startsWith('A')) return 'var(--color-success)'
  if (grade.startsWith('B')) return 'var(--color-info)'
  if (grade.startsWith('C')) return 'var(--color-warning)'
  return 'var(--color-danger)'
}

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

function metricText(m: Metric): string {
  if (typeof m.value === 'number') {
    const digits = Math.abs(m.value) < 10 ? 2 : 1
    return new Intl.NumberFormat(locale.value, { maximumFractionDigits: digits }).format(m.value)
  }
  if (typeof m.value === 'boolean') return m.value ? t('testLayout.yes') : t('testLayout.no')
  if (m.value === null) return '—'
  return m.value
}

function moduleIcon(id: string): Component | null {
  return modules.value.find((m) => m.id === id)?.icon ?? null
}
function moduleTitle(id: string) {
  const m = modules.value.find((m) => m.id === id)
  return m ? t(m.titleKey) : id
}
function metricLabel(id: string, key: string): string {
  const r = currentReport.value?.results.find((x) => x.id === id)
  const m = r?.metrics?.find((x) => x.key === key)
  return m ? t(m.labelKey) : key
}

function formatMs(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(locale.value, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function scoreLabel(score: number | null): string {
  if (score === null) return t('score.noData')
  return String(score)
}

async function loadHistory() {
  const { listHistory, compareWithPrevious } = await historyModule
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
  const root = reportRoot.value
  if (!root || !currentReport.value) return
  const { downloadHtmlReport } = await import('@/core/htmlReport')
  const styles = getComputedStyle(document.body)
  const page = getComputedStyle(root)
  const theme = document.documentElement.getAttribute('data-theme')
  await downloadHtmlReport(root, document, {
    locale: locale.value,
    // M3: the exported <title> follows the report's profile, like the heading.
    title: `${t(reportExportTitleKey(reportProfile.value))} — ${formatDate(currentReport.value.createdAt)}`,
    footer: `Exported from PC Test Online · ${formatDate(new Date().toISOString())} · v${APP_VERSION}`,
    background: styles.backgroundColor,
    color: styles.color,
    maxWidth: page.maxWidth === 'none' ? '960px' : page.maxWidth,
    padding: page.padding,
    theme,
  })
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
  // Audit M1 r1 #2: the JSON is the report on screen, not a fresh desktop one.
  const r = currentReport.value
  if (!r) return
  const { exportJson } = await import('@/core/report')
  await exportJson(r)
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

function openResetDialog() {
  resetTrigger.value = document.activeElement instanceof HTMLElement ? document.activeElement : null
  resetDialogOpen.value = true
}
function closeResetDialog() {
  resetDialogOpen.value = false
}
function onResetDialogKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    closeResetDialog()
    return
  }
  if (e.key !== 'Tab' || !resetDialogRef.value) return
  const list = Array.from(
    resetDialogRef.value.querySelectorAll<HTMLElement>('button:not([disabled])'),
  )
  const first = list[0]
  const last = list[list.length - 1]
  if (!first || !last) return
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}
async function confirmReset() {
  const { reset } = await import('@/core/results')
  reset()
  resetDialogOpen.value = false
  // W5 review #5: a rejected push (a navigation guard, a chunk 404) must not
  // surface as an unhandled rejection.
  await router.push('/').catch((err: unknown) => console.error('reset navigation failed', err))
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
  bodyLoading.value = true
  try {
    await loadFromHashInner(hash)
  } finally {
    bodyLoading.value = false
  }
}

async function loadFromHashInner(hash: string) {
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
    // A build failure must not escape as an unhandled rejection (the mount
    // awaits this), and it must not leave the placeholders behind either:
    // bodyLoading is cleared in the finally of loadFromHash.
    try {
      const { buildReportV2 } = await import('@/core/report')
      report.value = await buildReportV2(profile.value)
    } catch (err) {
      console.error('report build failed', err)
    }
  }
}

/* ---------- More menu ---------- */
function toggleMore(): void {
  moreTrigger.value = document.activeElement instanceof HTMLElement ? document.activeElement : null
  moreOpen.value = !moreOpen.value
  if (moreOpen.value) {
    nextTick(() => moreRef.value?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()).catch(
      () => undefined,
    )
  }
}
function closeMore(restoreFocus = true): void {
  if (!moreOpen.value) return
  moreOpen.value = false
  if (restoreFocus) nextTick(() => moreTrigger.value?.focus()).catch(() => undefined)
}
/** Menu items run their action and close the menu (except the reset dialog). */
function runFromMenu(fn: () => void | Promise<void>): void {
  closeMore(false)
  // Promise.resolve().then(fn): a synchronous throw from fn becomes a rejection
  // instead of escaping the handler.
  Promise.resolve()
    .then(fn)
    .catch((err: unknown) => console.error('menu action failed', err))
}
function onMoreKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    e.preventDefault()
    closeMore()
    return
  }
  if (e.key !== 'Tab') return
  // Tab leaves the menu: close it, but keep the browser's own focus move.
  closeMore(false)
}
function onDocPointer(e: MouseEvent): void {
  if (!moreRef.value) return
  const target = e.target
  if (target instanceof Node && !moreRef.value.contains(target)) closeMore(false)
}
function onDocKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && moreOpen.value) closeMore()
}

onMounted(async () => {
  await loadFromHash()
  await loadHistory()
  // Named handler, removed on unmount: a remount must not stack listeners that
  // each re-decode the share payload.
  window.addEventListener('hashchange', onHashChange)
  document.addEventListener('click', onDocPointer)
  document.addEventListener('keydown', onDocKeydown)
})

function onHashChange(): void {
  loadFromHash().catch((err: unknown) => console.error('share payload decode failed', err))
}

onUnmounted(() => {
  window.removeEventListener('hashchange', onHashChange)
  document.removeEventListener('click', onDocPointer)
  document.removeEventListener('keydown', onDocKeydown)
  closeMore(false)
})
</script>

<style scoped>
.report-page {
  display: flex;
  flex-direction: column;
  gap: var(--sp-6);
  width: 100%;
  max-width: var(--content-max);
  margin: 0 auto;
  padding: var(--sp-6) var(--sp-6) var(--sp-12);
}

/* ---------- header ---------- */
.report-page__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--sp-4);
}
.report-page__head-text {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  min-width: 0;
}
.report-page__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--fs-3xl);
  font-weight: var(--fw-bold);
  line-height: var(--lh-tight);
}
.report-page__profile {
  margin-left: var(--sp-1-5);
  padding: 1px var(--sp-1-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xs);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-semibold);
  letter-spacing: var(--ls-wide);
  text-transform: uppercase;
  color: var(--color-text-3);
}
.report-page__date {
  color: var(--color-text-3);
  font-size: var(--fs-sm);
  font-family: var(--font-mono);
  margin: 0;
}
.report-page__actions {
  display: flex;
  gap: var(--sp-2);
  flex-wrap: wrap;
}
.report-page__danger {
  color: var(--color-danger);
}
/* ---------- More menu ---------- */
.report-page__more {
  position: relative;
}
.report-page__menu {
  position: absolute;
  top: calc(100% + var(--sp-1));
  right: 0;
  z-index: var(--z-sticky);
  display: flex;
  flex-direction: column;
  min-width: max-content;
  max-width: min(80vw, 320px);
  padding: var(--sp-1);
  box-shadow: var(--shadow-2);
}
.report-page__menu-item {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  width: 100%;
  padding: var(--sp-2) var(--sp-3);
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-2);
  font: inherit;
  font-size: var(--fs-sm);
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}
.report-page__menu-item:hover:not(:disabled),
.report-page__menu-item:focus-visible {
  background: var(--color-surface-3);
  color: var(--color-text);
}
.report-page__menu-item:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.report-page__menu-item--danger {
  color: var(--color-danger);
}
.report-page__share-url {
  display: flex;
  gap: var(--sp-2);
}
.report-page__share-url input {
  flex: 1;
  padding: var(--sp-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface-2);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: var(--fs-sm);
}

/* ---------- chips ---------- */
.chip {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1-5);
  height: 22px;
  padding: 0 var(--sp-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xs);
  color: var(--color-text-2);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-semibold);
  white-space: nowrap;
  text-decoration: none;
}
a.chip:hover {
  text-decoration: none;
  color: var(--color-accent-text);
  border-color: var(--color-accent-line);
}

/* ---------- section heads ---------- */
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  flex-wrap: wrap;
  margin-bottom: var(--sp-4);
}
.section-title {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  font-size: var(--fs-lg);
  font-weight: var(--fw-semibold);
}
.section-head__action {
  margin-left: auto;
}
.count {
  padding: 0 var(--sp-1-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xs);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-medium);
  color: var(--color-text-3);
}

/* ---------- score hero ---------- */
.report-page__score {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-6);
  padding: var(--sp-6);
  background: var(--aurora), var(--color-surface-1);
}
/* P1: the unscored ring. Full 200px track, content centred inside it. */
.score-hero__gauge {
  position: relative;
  width: 200px;
  height: 200px;
  flex: 0 0 auto;
}
.score-hero__gauge-svg {
  display: block;
  transform: rotate(-135deg);
  transform-origin: 50% 50%;
}
.score-hero__gauge-track {
  stroke: var(--color-surface-4);
}
.score-hero__gauge-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--sp-1);
  text-align: center;
  pointer-events: none;
}
.score-hero__gauge-value {
  font-family: var(--font-mono);
  font-size: var(--fs-5xl);
  font-weight: var(--fw-bold);
  line-height: 1;
  color: var(--color-text-3);
}
.score-hero__gauge-label {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.score-hero__text {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  align-items: center;
  min-width: 0;
}
.score-hero__grade {
  font-family: var(--font-display);
  font-size: var(--fs-5xl);
  font-weight: var(--fw-black);
  letter-spacing: var(--ls-display);
  line-height: 1;
  color: var(--color-accent-text);
}
.score-hero__summary {
  color: var(--color-text-2);
  margin: 0;
}
.score-hero__nodata {
  color: var(--color-text-2);
  margin: 0;
}
.counter-strip {
  display: grid;
  /* W5 visual B: the strip wrapped 3+1 at 390px in Spanish. Four equal
     columns that may shrink below their content keep one row. */
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-1);
  overflow: hidden;
}
.counter-strip__cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--sp-2) var(--sp-5);
  border-right: 1px solid var(--color-border);
  min-width: 84px;
}
.counter-strip__cell:last-child {
  border-right: 0;
}
.counter-strip__num {
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
  font-weight: var(--fw-semibold);
  font-variant-numeric: tabular-nums;
  line-height: 1;
}
.counter-strip__label {
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
  text-transform: uppercase;
  letter-spacing: var(--ls-wide);
}
@media (min-width: 700px) {
  .report-page__score {
    flex-direction: row;
  }
  .score-hero__text {
    align-items: flex-start;
  }
}

/* ---------- worker cards ---------- */
.results-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--sp-4);
}
.worker {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.worker__head {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-3) var(--sp-4);
  border-bottom: 1px solid var(--color-border);
}
.worker__icon {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  flex-shrink: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface-2);
  color: var(--color-text-2);
}
.worker__title {
  flex: 1;
  margin: 0;
  font-size: var(--fs-md);
  font-weight: var(--fw-semibold);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.worker__time {
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  color: var(--color-text-3);
  font-variant-numeric: tabular-nums;
}
.worker__body {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  padding: var(--sp-4);
  flex: 1;
}
.worker__body--details {
  padding-top: 0;
}
.worker__details-title {
  margin: 0;
  font-size: var(--fs-2xs);
  font-weight: var(--fw-semibold);
  letter-spacing: var(--ls-wide);
  text-transform: uppercase;
  color: var(--color-text-3);
}
.readings--details {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.readings--details .readings__value {
  font-weight: var(--fw-regular);
  color: var(--color-text-2);
}
.worker__note {
  padding: 0 var(--sp-4) var(--sp-4);
}
.worker__foot {
  padding: var(--sp-2) var(--sp-4);
  border-top: 1px solid var(--color-border);
}
.worker__open {
  font-size: var(--fs-sm);
  color: var(--color-accent-text);
  text-decoration: none;
}
.worker__open:hover {
  text-decoration: underline;
}

/* ---------- readings ---------- */
.readings {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  /* W5 visual A: without a column gap a value ran straight into the next
     label ("Keys 12Rollover 6") at every width. */
  column-gap: var(--sp-6);
}
.readings__row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-2);
  padding: var(--sp-1-5) 0;
  border-bottom: 1px solid var(--color-border);
  min-width: 0;
}
.readings__label {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
  min-width: 0;
  /* W5 visual C: nowrap+ellipsis cut Spanish labels ("Tiempo hasta la carg…").
     Two lines are allowed; the row keeps its baseline alignment. */
  overflow-wrap: anywhere;
}
.readings__value {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}
.readings__unit {
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
  margin-left: var(--sp-1);
  font-family: var(--font-body);
  font-weight: var(--fw-regular);
}

/* ---------- tables ---------- */
.table {
  overflow: hidden;
}
.table__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-2-5) var(--sp-4);
  font-size: var(--fs-sm);
}
.table__row + .table__row {
  border-top: 1px solid var(--color-border);
}
.table__label {
  color: var(--color-text-2);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.table__value {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  color: var(--color-text);
}
.table__delta {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  min-width: 24px;
  color: var(--color-text-3);
}
.table__grade {
  font-family: var(--font-mono);
  font-weight: var(--fw-semibold);
  font-variant-numeric: tabular-nums;
}
.table__profile {
  color: var(--color-text-3);
}
.table__meta {
  color: var(--color-text-3);
  font-size: var(--fs-xs);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.table__remove {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border: 0;
  background: transparent;
  color: var(--color-text-3);
  cursor: pointer;
  border-radius: var(--radius-sm);
}
.table__remove:hover {
  color: var(--color-danger);
}
/* F3: the body is built from an async chunk; hold its two boxes open so the
   history section below does not move when the report lands. Measured rendered
   heights: .report-page__results 287px at both widths; .report-page__score 295px
   at 390px and 250px at 1280px (it stacks below the 700px breakpoint). */
.report-page__body-pending--score {
  min-block-size: 295px;
}
.report-page__body-pending--results {
  min-block-size: 287px;
}
@media (min-width: 700px) {
  .report-page__body-pending--score {
    min-block-size: 250px;
  }
}
/* ---------- reset dialog ---------- */
.reset-dialog-overlay {
  position: fixed;
  inset: 0;
  background: var(--color-overlay);
  z-index: var(--z-overlay);
}
.reset-dialog {
  /* native <dialog>: drop UA margins/padding/max-width, keep fixed centring */
  margin: 0;
  padding: 0;
  max-width: none;
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: var(--z-toast);
  width: min(90vw, 420px);
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  padding: var(--sp-5);
  box-shadow: var(--shadow-3);
}
.reset-dialog__title {
  margin: 0;
}
.reset-dialog__copy {
  color: var(--color-text-2);
  max-width: 46ch;
  margin: 0;
}
.reset-dialog__actions {
  display: flex;
  gap: var(--sp-2);
  justify-content: flex-end;
  margin-top: var(--sp-2);
}

@media (min-width: 1100px) {
  .results-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 639px) {
  .readings,
  .readings--details {
    grid-template-columns: minmax(0, 1fr);
  }
  /* W5 visual D: the worker title ellipsized in Spanish at 390px. */
  .worker__title {
    overflow: visible;
    text-overflow: clip;
    white-space: normal;
  }
  .report-page__title {
    font-size: var(--fs-2xl);
  }
  /* G1: same 16px side gutter as home and the test pages (was 24px). */
  .report-page {
    padding: var(--sp-6) var(--sp-4) var(--sp-12);
  }
  /* The header actions never wrap into ragged rows: the two primaries share the
     first row and More sizes to its label. */
  /* The header actions never wrap into ragged rows: the two primaries share
     the first row and More sizes to its label. R3: the buttons size to their
     content so the full label and its padding fit; the row scrolls if a
     locale needs more room than the viewport has. */
  .report-page__actions {
    flex-wrap: nowrap;
    width: 100%;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .report-page__actions::-webkit-scrollbar {
    display: none;
  }
  .report-page__actions > .kit-button,
  .report-page__more {
    flex: 0 0 auto;
    min-width: max-content;
  }
  .report-page__actions .kit-button__label {
    overflow: visible;
    text-overflow: clip;
  }
  .table__row--history {
    grid-template-columns: minmax(0, 1fr) auto auto;
  }
  /* W5 visual B: tighter cells so the Spanish labels fit the 390px row. */
  .counter-strip__cell {
    min-width: 0;
    padding: var(--sp-2);
  }
  .counter-strip__label {
    letter-spacing: 0;
  }
  .table__meta {
    display: none;
  }
}

@media print {
  .topbar,
  .rail,
  .drawer,
  .drawer-overlay,
  .toast-host,
  .report-page__actions,
  .reset-dialog,
  .reset-dialog-overlay,
  .worker__open,
  .table__remove {
    display: none !important;
  }
  .report-page {
    background: var(--color-surface-1);
    color: var(--color-text);
  }
}
</style>
