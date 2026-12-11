<template>
  <div class="overview">
    <!-- ================= HERO ================= -->
    <section class="hero">
      <div class="hero__bg" aria-hidden="true" />
      <div class="hero__inner">
        <div class="hero__copy">
          <span class="hero__chip">
            <span class="hero__chip-dot" />
            {{ t('home.eyebrow') }}
          </span>
          <h1 class="hero__title" tabindex="-1">
            {{ t(heroTitleA) }}
            <span class="text-gradient">{{ t(heroTitleB) }}</span>
          </h1>
          <p class="hero__lead">
            {{ t(heroLead) }}
          </p>
          <!-- M1: the profile switch re-filters the whole page live. -->
          <ProfileSwitch class="hero__profile" />
          <div class="hero__ctas">
            <KitButton variant="primary" size="lg" @click="startOrContinue">
              <template #leading>
                <Play :size="16" />
              </template>
              {{ primaryLabel }}
            </KitButton>
            <KitButton variant="secondary" size="lg" @click="scrollToGrid">
              {{ t('home.chooseTest') }}
            </KitButton>
            <KitButton v-if="counts.done > 0" variant="ghost" size="lg" @click="openReset">
              <template #leading>
                <RotateCcw :size="15" />
              </template>
              {{ t('home.startOver') }}
            </KitButton>
          </div>
          <ul class="hero__facts">
            <li><ShieldCheck :size="14" />{{ t('home.trust.device') }}</li>
            <li><WifiOff :size="14" />{{ t('home.trust.offline') }}</li>
            <li data-testid="hero-time">
              <Timer :size="14" />{{
                t('home.facts.time', { count: flow.length, minutes: totalMinutes })
              }}
            </li>
          </ul>
        </div>
        <div class="hero__visual">
          <SystemMap :score="score.score" />
        </div>
      </div>
    </section>

    <div class="overview__body">
      <!-- ================= STATS ================= -->
      <section class="stats" :aria-label="t('home.stats.label')">
        <article class="stat surface">
          <header class="stat__head">
            <span>{{ t('home.stats.tested') }}</span>
            <CircleCheck :size="14" />
          </header>
          <div class="stat__num">
            {{ counts.done }}<span class="stat__of">/{{ counts.total }}</span>
          </div>
          <p class="stat__sub">
            {{
              t('home.stats.testedSub', {
                passed: counts.passed,
                failed: counts.failed,
                skipped: counts.skipped,
              })
            }}
          </p>
          <div class="stat__bars" aria-hidden="true">
            <!-- One segment per main-flow test: the bar must agree with the n/N
                 above it, so the optional extras are excluded. -->
            <span
              v-for="m in flow"
              :key="m.id"
              class="stat__bar"
              :class="`stat__bar--${statusOf(m.id)}`"
            />
          </div>
        </article>

        <article class="stat surface">
          <header class="stat__head">
            <span>{{ t('score.title') }}</span>
            <Activity :size="14" />
          </header>
          <div class="stat__num" :class="scoreTone">
            {{ score.score ?? '—'
            }}<span v-if="score.grade" class="stat__grade">{{ score.grade }}</span>
          </div>
          <p class="stat__sub">
            {{ score.score === null ? t('score.noData') : t('home.stats.scoreSub') }}
          </p>
          <div class="stat__meter">
            <span class="stat__meter-fill" :style="{ width: `${score.score ?? 0}%` }" />
          </div>
        </article>

        <article class="stat surface">
          <header class="stat__head">
            <span>{{ t('home.stats.time') }}</span>
            <Clock :size="14" />
          </header>
          <div class="stat__num">
            {{ timeSpent }}
          </div>
          <p class="stat__sub">
            {{ t('home.stats.timeSub', { minutes: totalMinutes }) }}
          </p>
          <!-- A real track, the same meter the score card uses: the share of the
               measured time this device has actually spent testing. -->
          <div
            class="stat__meter"
            :role="timeShare === null ? undefined : 'img'"
            :aria-label="
              timeShare === null ? undefined : t('home.stats.timeShare', { share: timeShare ?? 0 })
            "
          >
            <span class="stat__meter-fill" :style="{ width: `${timeShare ?? 0}%` }" />
          </div>
        </article>

        <article class="stat surface">
          <header class="stat__head">
            <span>{{ t('home.stats.device') }}</span>
            <Laptop :size="14" />
          </header>
          <div class="stat__num stat__num--text">
            {{ env ? env.browser.name : '—' }}
          </div>
          <p class="stat__sub">
            {{ env ? `${env.os.name} ${env.os.version}`.trim() : t('home.device.detecting') }}
          </p>
          <div class="stat__chips">
            <span class="chip">{{ env?.cores ?? '—' }} {{ t('home.device.threadsShort') }}</span>
            <span class="chip">{{
              env ? formatDeviceMemory(env.memoryGb, t('home.device.memoryCapped'), '—') : '—'
            }}</span>
            <span class="chip">{{ env ? `${env.screen.width}×${env.screen.height}` : '—' }}</span>
          </div>
        </article>
      </section>

      <KitCallout v-if="env && !env.secureContext" tone="warning" :title="t('home.httpsTitle')">
        {{ t('capability.help.insecure-context') }}
      </KitCallout>

      <!-- ================= TESTS ================= -->
      <section id="all-tests" class="tests">
        <header class="section-head">
          <h2 class="section-title">
            {{ t('home.allTests') }}
            <span class="count">{{ mainModules.length }}</span>
          </h2>
          <!-- The chip row scrolls horizontally under 640px (with an edge fade as
               the affordance) instead of clipping mid-word. -->
          <div
            ref="filterRow"
            class="tests__filter"
            :class="{ 'tests__filter--scroll': filterScrollable }"
          >
            <KitSegmented
              v-model="filter"
              :options="filterOptions"
              :label="t('home.filter')"
              size="sm"
            />
            <span v-if="filterScrollable" class="tests__filter-hint" aria-hidden="true">{{
              t('home.filterScrollHint')
            }}</span>
          </div>
        </header>

        <div class="tests__grid">
          <router-link
            v-for="m in mainModules"
            :key="m.id"
            :to="`/test/${m.id}`"
            class="test-card"
            :class="[`test-card--${statusOf(m.id)}`, { 'test-card--blocked': !isUsable(m) }]"
          >
            <div class="test-card__top">
              <span class="test-card__icon">
                <component :is="m.icon" :size="18" />
              </span>
              <!-- H1: exactly one status per card. A test that really ran shows
                   its badge here; everything else is decided in the footer. -->
              <KitStatusBadge v-if="hasRealStatus(m.id)" :status="statusOf(m.id)" />
            </div>
            <h3 class="test-card__title overview__title">
              {{ t(m.titleKey) }}
            </h3>
            <!-- H2: an unavailable test keeps its own description; the neutral
                 "Unavailable" pill below already says the capability is missing. -->
            <p class="test-card__desc">
              {{ t(m.descriptionKey) }}
            </p>
            <!-- H1/H2: one status. A module that cannot run (or needs something)
                 shows only the neutral "Unavailable" pill, with the specific
                 reason as its title and accessible description; otherwise the
                 footer shows only readiness (or the real state once run). -->
            <div class="test-card__foot">
              <template v-if="!isUsable(m)">
                <span class="chip" :class="capTone(m)" :title="t(`capability.help.${stateOf(m)}`)">
                  <span class="chip__dot" />
                  {{ t('capability.state.unavailable') }}
                  <span class="visually-hidden">{{ t(`capability.help.${stateOf(m)}`) }}</span>
                </span>
              </template>
              <!-- A test that really ran already carries its badge above. -->
              <template v-else-if="!hasRealStatus(m.id)">
                <span class="test-card__eta">{{ etaText(m) }}</span>
              </template>
              <ArrowUpRight class="test-card__go" :size="16" />
            </div>
          </router-link>
        </div>
      </section>

      <!-- U4: the optional extras are not part of the check. They get their own
           section below the main grid, so the grid's count stays the core flow. -->
      <section v-if="extraModules.length" id="extras" class="tests">
        <header class="section-head">
          <h2 class="section-title">
            {{ t('home.extrasTitle') }}
            <span class="count">{{ extraModules.length }}</span>
          </h2>
          <span class="tests__note">{{ t('home.extrasNote') }}</span>
        </header>

        <div class="tests__grid">
          <router-link
            v-for="m in extraModules"
            :key="m.id"
            :to="`/test/${m.id}`"
            class="test-card"
            :class="[`test-card--${statusOf(m.id)}`, { 'test-card--blocked': !isUsable(m) }]"
          >
            <div class="test-card__top">
              <span class="test-card__icon">
                <component :is="m.icon" :size="18" />
              </span>
              <span class="chip chip--optional">{{ t('home.optional') }}</span>
            </div>
            <h3 class="test-card__title overview__title">
              {{ t(m.titleKey) }}
            </h3>
            <p class="test-card__desc">
              {{ t(m.descriptionKey) }}
            </p>
            <div class="test-card__foot">
              <span class="test-card__eta">{{ etaText(m) }}</span>
              <ArrowUpRight class="test-card__go" :size="16" />
            </div>
          </router-link>
        </div>
      </section>

      <!-- ================= DEVICE ================= -->
      <section v-if="env" class="device surface">
        <header class="section-head section-head--inset">
          <h2 class="section-title">
            {{ t('home.deviceSection') }}
          </h2>
          <span class="device__note">{{ t('home.device.note') }}</span>
        </header>
        <dl class="device__grid">
          <div v-for="row in deviceRows" :key="row.label" class="device__row">
            <dt>{{ row.label }}</dt>
            <dd>{{ row.value }}</dd>
          </div>
        </dl>
      </section>

      <footer class="footer">
        <BrandMark />
        <p>{{ t('home.footer.tagline') }}</p>
        <nav class="footer__links">
          <a
            href="https://github.com/oemasync/pc-test-online"
            target="_blank"
            rel="noopener noreferrer"
            >{{ t('header.source') }}</a
          >
          <a href="https://buymeacoffee.com/omiinaya" target="_blank" rel="noopener noreferrer">{{
            t('header.coffee')
          }}</a>
          <span class="mono">v{{ version }}</span>
        </nav>
      </footer>
    </div>

    <!-- ================= START OVER DIALOG ================= -->
    <div v-if="resetDialogOpen" class="dialog-overlay" @click.self="closeReset">
      <div
        ref="dialogRef"
        class="dialog surface"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="dialogTitleId"
        @keydown="onDialogKeydown"
      >
        <h2 :id="dialogTitleId">
          {{ t('home.resetTitle') }}
        </h2>
        <p>{{ t('home.resetBody') }}</p>
        <div class="dialog__actions">
          <KitButton variant="ghost" @click="closeReset">
            {{ t('buttons.cancel') }}
          </KitButton>
          <KitButton variant="danger" @click="confirmReset">
            {{ t('home.startOver') }}
          </KitButton>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, useId, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { reset, useResults } from '@/core/results'
import { computeScore } from '@/core/score'
import type { EnvironmentInfo } from '@/core/environment'
import { formatDeviceMemory, formatDpr } from '@/core/environment'
import type { TestModule, TestStatus } from '@/core/types'
import { useModuleStates } from '@/ui/shell/useModuleStates'
import { useGuided } from '@/ui/shell/useGuided'
import { useReducedMotion } from '@/lib/useReducedMotion'
import BrandMark from '@/ui/shell/BrandMark.vue'
import SystemMap from '@/ui/shell/SystemMap.vue'
import ProfileSwitch from '@/ui/shell/ProfileSwitch.vue'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import KitSegmented from '@/ui/kit/KitSegmented.vue'
import KitStatusBadge from '@/ui/kit/KitStatusBadge.vue'
import {
  Activity,
  ArrowUpRight,
  CircleCheck,
  Clock,
  Laptop,
  Play,
  RotateCcw,
  ShieldCheck,
  Timer,
  WifiOff,
} from 'lucide-vue-next'
import pkg from '../../package.json'

const { t } = useI18n()
const router = useRouter()
const guided = useGuided()
const results = useResults()
const { modules, flow, extras, groups, profile, stateOf, isUsable, statusOf, counts, nextUp } =
  useModuleStates()

// M1: the hero copy follows the active profile; desktop keeps the original text.
const heroTitleA = computed(() =>
  profile.value === 'phone'
    ? 'home.titlePhoneA'
    : profile.value === 'tablet'
      ? 'home.titleTabletA'
      : 'home.titleA',
)
const heroTitleB = computed(() =>
  profile.value === 'phone'
    ? 'home.titlePhoneB'
    : profile.value === 'tablet'
      ? 'home.titleTabletB'
      : 'home.titleB',
)
const heroLead = computed(() =>
  profile.value === 'phone'
    ? 'home.leadPhone'
    : profile.value === 'tablet'
      ? 'home.leadTablet'
      : 'home.lead',
)

const version = pkg.version
const env = shallowRef<EnvironmentInfo | null>(null)
const filter = ref('all')
const { reduced: reducedMotion } = useReducedMotion()
const resetDialogOpen = ref(false)
const resetTrigger = ref<HTMLElement | null>(null)
const dialogRef = ref<HTMLElement | null>(null)
const dialogTitleId = useId()

/**
 * The chip row scrolls (rather than clips) below this viewport width — but only
 * when it actually overflows: at 390px in a wide font the row can still fit, and
 * a fade with nothing to scroll is a lie. `filterQuery` is the viewport test,
 * `measureFilter` the overflow test.
 */
const SCROLL_QUERY = '(max-width: 640px)'
const filterScrollable = ref(false)
const filterRow = ref<HTMLElement | null>(null)
let filterQuery: MediaQueryList | null = null
const onFilterQuery = (e: MediaQueryListEvent): void => {
  measureFilter(e.matches)
}
/**
 * Overflow is only possible when the row is a scroller (narrow viewport), and
 * the element that actually scrolls is the segmented control inside it (the kit
 * owns its overflow) — so that is what gets measured. The fade and the hint are
 * then rendered on the row.
 */
function measureFilter(narrow: boolean): void {
  const row = filterRow.value
  const seg = row?.querySelector<HTMLElement>('.kit-segmented')
  filterScrollable.value = narrow && !!seg && seg.scrollWidth > seg.clientWidth + 1
}

// U6: the estimate covers the main flow; an extra is optional and not counted.
// M1: a computed, not a const — switching device profile re-filters the flow, so
// the "~M min" label, the stats line and the timeline budget must all follow.
const totalMinutes = computed(() =>
  Math.max(1, Math.round(flow.value.reduce((s, m) => s + (m.estimatedSeconds ?? 45), 0) / 60)),
)

// U6: the health score covers the main flow only — gamepad is an optional extra
// and is never scored, so it can neither raise nor lower the number.
const score = computed(() =>
  computeScore(
    results.value,
    flow.value.map((m) => m.id),
  ),
)
const scoreTone = computed(() => {
  const s = score.value.score
  if (s === null) return ''
  return s >= 90 ? 'tone-ok' : s >= 60 ? 'tone-warn' : 'tone-err'
})

const primaryLabel = computed(() =>
  counts.value.done > 0 && counts.value.done < counts.value.total
    ? t('home.continue', { done: counts.value.done, total: counts.value.total })
    : t('home.startFull'),
)

function activeMsOf(id: string): number {
  return results.value[id]?.activeMs ?? 0
}
const totalActiveMs = computed(() => modules.value.reduce((s, m) => s + activeMsOf(m.id), 0))
const timeSpent = computed(() => {
  const sec = Math.round(totalActiveMs.value / 1000)
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
})
/**
 * How much of a full check's estimated time this session has actually spent, as a
 * 0–100 bar width. Null until some time is recorded, so the track reads as empty
 * rather than as a placeholder.
 */
const timeShare = computed(() => {
  if (totalActiveMs.value <= 0) return null
  const budgetMs = Math.max(1, totalMinutes.value * 60_000)
  return Math.max(2, Math.min(100, Math.round((totalActiveMs.value / budgetMs) * 100)))
})

/** Statuses that mean the test really ran: only these earn the top badge. */
const REAL_STATUSES: readonly TestStatus[] = ['running', 'passed', 'failed', 'skipped']
function hasRealStatus(id: string): boolean {
  return REAL_STATUSES.includes(statusOf(id))
}

/**
 * Footer readout for a usable module: the real state once run, readiness (with
 * the estimate) before. Unusable modules never reach here — they show the
 * "Unavailable" pill instead, so a card can never say "Ready" and "No device
 * detected" at the same time.
 */
function etaText(m: TestModule): string {
  if (hasRealStatus(m.id)) return t(`status.${statusOf(m.id)}`)
  const secs = m.estimatedSeconds ?? 45
  return `${t('capability.state.available')} · ~${secs}s`
}

// M1: the chips are built from the groups this profile actually has, so a phone
// never shows an empty "Performance" filter and desktop keeps its Extras chip.
const filterOptions = computed(() => [
  { value: 'all', label: t('home.filterAll') },
  ...groups.value.map((g) => ({
    value: g.category,
    label:
      g.category === 'extras'
        ? t('home.filterExtras')
        : t(`categories.${g.category}` as 'categories.input'),
  })),
])
// U4: the main grid is the core flow; the extras are shown separately below it.
const mainModules = computed(() =>
  filter.value === 'all'
    ? flow.value
    : flow.value.filter((m) => (m.category ?? 'system') === filter.value),
)
// M1: the extras are the active profile's optional modules.
const extraModules = computed(() => extras.value)

/** Neutral for every unavailable state (unsupported included): never red/amber. */
function capTone(m: TestModule): string {
  switch (stateOf(m)) {
    case 'available':
      return 'chip--ok'
    case 'needs-permission':
      return 'chip--info'
    case 'insecure-context':
      return 'chip--warn'
    default:
      return ''
  }
}

const deviceRows = computed(() => {
  const e = env.value
  if (!e) return []
  // `platform` is dropped: it repeats the OS row ("Linux" under "OS: Linux").
  // The CPU architecture carries the detail the platform string used to hint at.
  return [
    { label: t('home.device.browser'), value: `${e.browser.name} ${e.browser.version}`.trim() },
    { label: t('home.device.os'), value: `${e.os.name} ${e.os.version}`.trim() },
    { label: t('home.device.architecture'), value: cpuArchitecture(e) },
    { label: t('home.device.cores'), value: e.cores != null ? String(e.cores) : '—' },
    {
      label: t('home.device.memory'),
      value: formatDeviceMemory(
        e.memoryGb,
        t('home.device.memoryCapped'),
        t('home.device.notReported'),
      ),
    },
    {
      label: t('home.device.screen'),
      value: `${e.screen.width}×${e.screen.height} @${formatDpr(e.screen.dpr)} · ${e.screen.colorDepth}-bit`,
    },
    { label: t('home.device.touch'), value: String(e.touchPoints) },
    {
      label: t('home.device.secure'),
      value: e.secureContext ? t('home.device.yes') : t('home.device.no'),
    },
    { label: t('home.device.timezone'), value: e.timeZone },
  ]
})

/**
 * The CPU architecture ("x86" / "arm"), which is what the dropped Platform row
 * used to hint at. `navigator.platform` is only a rough hint (it is "Linux" on
 * Linux, which would repeat the OS row), so the user-agent data and the UA
 * string are consulted first and the platform string is the last resort.
 */
function cpuArchitecture(e: EnvironmentInfo): string {
  const uaData =
    typeof navigator !== 'undefined'
      ? (navigator as { userAgentData?: { architecture?: string } }).userAgentData
      : undefined
  const arch = uaData?.architecture?.trim()
  if (arch) return /arm/i.test(arch) ? 'arm' : 'x86'
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  if (/aarch64|arm64|armv|aarch/i.test(ua)) return 'arm'
  if (/x86_64|x64|amd64|i[3-6]86|Win64|WOW64/i.test(ua)) return 'x86'
  const p = e.platform.trim()
  if (/arm|aarch/i.test(p)) return 'arm'
  if (/x64|x86|amd64|i[3-6]86/i.test(p)) return 'x86'
  // Nothing usable: say so rather than repeating the OS row.
  return '—'
}

function startOrContinue(): void {
  guided.start()
  // U4: Start full check walks the main flow; an extra is never the first step.
  const first = nextUp() ?? flow.value.find((m) => isUsable(m)) ?? flow.value[0]
  if (first) {
    void router.push(`/test/${first.id}`).catch((err: unknown) => {
      console.error('start navigation failed', err)
    })
  }
}
function scrollToGrid(): void {
  const target = document.getElementById('all-tests')
  if (!target) return
  // smooth scrolling is motion: honour the OS preference
  target.scrollIntoView({ behavior: reducedMotion.value ? 'auto' : 'smooth', block: 'start' })
}
function confirmReset(): void {
  reset()
  guided.stop()
  resetDialogOpen.value = false
}
function openReset(): void {
  resetTrigger.value = document.activeElement instanceof HTMLElement ? document.activeElement : null
  resetDialogOpen.value = true
}
function closeReset(): void {
  resetDialogOpen.value = false
}
function onDialogKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    closeReset()
    return
  }
  if (e.key !== 'Tab' || !dialogRef.value) return
  const list = Array.from(dialogRef.value.querySelectorAll<HTMLElement>('button:not([disabled])'))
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
// M1: a profile switch rebuilds the chip row, so a filter that no longer exists
// must not survive it (desktop "Extras" → phone has none).
watch(filterOptions, (opts) => {
  if (filter.value !== 'all' && !opts.some((o) => o.value === filter.value)) filter.value = 'all'
})

watch(resetDialogOpen, (open) => {
  if (open) {
    void nextTick(() => dialogRef.value?.querySelector<HTMLElement>('button')?.focus())
    return
  }
  // closing drops the dialog (and the button inside it) out of the DOM: put
  // focus back on the control that opened it.
  void nextTick(() => resetTrigger.value?.focus())
})

onMounted(async () => {
  // The media query is bound here and unbound in onUnmounted, so the async env
  // probe below can never leave a listener behind.
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    filterQuery = window.matchMedia(SCROLL_QUERY)
    await nextTick()
    measureFilter(filterQuery.matches)
    filterQuery.addEventListener('change', onFilterQuery)
  }
  try {
    const { getEnvironment } = await import('@/core/environment')
    env.value = await getEnvironment()
  } catch {
    env.value = null
  }
})

onUnmounted(() => {
  filterQuery?.removeEventListener('change', onFilterQuery)
  filterQuery = null
  // the row is gone with the page; a stale flag would re-add the fade on remount
  filterScrollable.value = false
})
</script>

<style scoped>
.overview {
  position: relative;
}

/* ---------- hero ---------- */
.hero {
  position: relative;
  overflow: hidden;
}
.hero__bg {
  position: absolute;
  inset: 0;
  background:
    var(--aurora),
    linear-gradient(var(--grid-line) 1px, transparent 1px) 0 0 / 48px 48px,
    linear-gradient(90deg, var(--grid-line) 1px, transparent 1px) 0 0 / 48px 48px;
  mask-image: linear-gradient(180deg, #000 55%, transparent 100%);
  -webkit-mask-image: linear-gradient(180deg, #000 55%, transparent 100%);
  pointer-events: none;
}
.hero__inner {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  align-items: center;
  gap: var(--sp-10);
  max-width: var(--content-max);
  margin: 0 auto;
  padding: var(--sp-16) var(--sp-6) var(--sp-12);
}
.hero__copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--sp-6);
}
.hero__chip {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  height: 26px;
  padding: 0 var(--sp-2-5);
  border: 1px solid var(--color-accent-line);
  border-radius: var(--radius-pill);
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
  font-size: var(--fs-xs);
  font-weight: var(--fw-medium);
}
.hero__chip-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-success);
  box-shadow: 0 0 0 3px var(--color-success-soft);
}
.hero__title {
  font-size: var(--fs-5xl);
  font-weight: var(--fw-black);
  letter-spacing: var(--ls-display);
  line-height: 1.02;
  max-width: 13ch;
  text-wrap: balance;
}
.hero__title .text-gradient {
  display: inline;
  padding-bottom: 0.08em;
}
.hero__lead {
  max-width: 52ch;
  font-size: var(--fs-lg);
  line-height: 1.6;
  color: var(--color-text-3);
}
.hero__ctas {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.hero__profile {
  margin-top: var(--sp-3);
}
.hero__facts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2) var(--sp-5);
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.hero__facts li {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1-5);
}
.hero__facts svg {
  color: var(--color-accent-text);
}
.hero__visual {
  display: flex;
  justify-content: center;
}

/* ---------- body ---------- */
.overview__body {
  display: flex;
  flex-direction: column;
  gap: var(--sp-10);
  max-width: var(--content-max);
  margin: 0 auto;
  padding: var(--sp-8) var(--sp-6) var(--sp-12);
}

/* ---------- stat cards (Iris) ---------- */
.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--sp-4);
  margin-top: calc(var(--sp-12) * -1 - var(--sp-2));
  position: relative;
}
.stat {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  padding: var(--sp-4);
  min-height: 150px;
}
.stat__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  color: var(--color-text-2);
}
.stat__head svg {
  color: var(--color-text-3);
}
.stat__num {
  display: flex;
  align-items: baseline;
  gap: var(--sp-1);
  margin-top: var(--sp-2);
  font-family: var(--font-mono);
  font-size: var(--fs-stat);
  font-weight: var(--fw-bold);
  letter-spacing: -0.03em;
  color: var(--color-text);
  line-height: 1.1;
}
.stat__num--text {
  font-family: var(--font-body);
  font-size: var(--fs-xl);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.stat__of {
  font-size: var(--fs-md);
  color: var(--color-text-3);
}
.stat__grade {
  margin-left: var(--sp-2);
  padding: 1px var(--sp-1-5);
  border: 1px solid currentColor;
  border-radius: var(--radius-xs);
  font-size: var(--fs-xs);
}
.tone-ok {
  color: var(--color-success);
}
.tone-warn {
  color: var(--color-warning);
}
.tone-err {
  color: var(--color-danger);
}
.stat__sub {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.stat__bars {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 28px;
  margin-top: auto;
  padding-top: var(--sp-3);
}
.stat__bar {
  flex: 1;
  height: 40%;
  border-radius: 2px;
  background: var(--color-surface-4);
}
.stat__bar--running {
  height: 60%;
  background: var(--color-info);
}
.stat__bar--passed {
  height: 100%;
  background: var(--color-success);
}
.stat__bar--failed {
  height: 100%;
  background: var(--color-danger);
}
.stat__bar--skipped {
  height: 70%;
  background: var(--color-warning);
}
.stat__bar--time {
  background: var(--color-accent);
  opacity: 0.85;
}
.stat__meter {
  height: 6px;
  margin-top: auto;
  border-radius: var(--radius-pill);
  background: var(--color-surface-4);
  overflow: hidden;
}
.stat__meter-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--gradient-brand);
  transition: width var(--dur-4) var(--ease-out);
}
.stat__chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-1);
  margin-top: auto;
  padding-top: var(--sp-3);
}

/* ---------- chips (Iris) ---------- */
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
}
.chip__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
.chip--optional {
  color: var(--color-text-2);
  background: var(--color-surface-2);
  border-color: var(--color-border);
}
.chip--ok {
  color: var(--color-success);
  background: var(--color-success-soft);
  border-color: var(--color-success-line);
}
.chip--info {
  color: var(--color-info);
  background: var(--color-info-soft);
  border-color: var(--color-info-line);
}
.chip--warn {
  color: var(--color-warning);
  background: var(--color-warning-soft);
  border-color: var(--color-warning-line);
}

/* ---------- section heads (Iris) ---------- */
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  flex-wrap: wrap;
  margin-bottom: var(--sp-4);
}
.section-head--inset {
  margin: 0;
  padding: var(--sp-3) var(--sp-4);
  border-bottom: 1px solid var(--color-border);
}
.section-title {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  font-size: var(--fs-lg);
  font-weight: var(--fw-semibold);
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

/* ---------- test cards ---------- */
.tests__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(268px, 1fr));
  gap: var(--sp-3);
}
/* U4: the extras section sits under the main grid and says why it is separate. */
.tests__note {
  color: var(--color-text-2);
  font-size: var(--fs-sm);
}
/* The filter row owns the narrow-screen case: it scrolls, and an edge fade on
   the right says "there is more". */
.tests__filter {
  position: relative;
  max-width: 100%;
  min-width: 0;
}
.tests__filter--scroll {
  padding-right: var(--sp-6);
  mask-image: linear-gradient(90deg, #000 calc(100% - var(--sp-8)), transparent 100%);
  -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - var(--sp-8)), transparent 100%);
}
.tests__filter--scroll :deep(.kit-segmented) {
  display: flex;
  width: 100%;
  max-width: 100%;
}
.tests__filter-hint {
  display: none;
}
.tests__filter--scroll .tests__filter-hint {
  display: block;
  margin-top: var(--sp-1);
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
}
.test-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  min-height: 180px;
  padding: var(--sp-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface-1);
  box-shadow: var(--shadow-1);
  color: var(--color-text);
  text-decoration: none;
  overflow: hidden;
  transition:
    border-color var(--dur-2) var(--ease-out),
    transform var(--dur-2) var(--ease-out),
    box-shadow var(--dur-2) var(--ease-out);
}
.test-card::after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(80% 60% at 0% 0%, var(--color-accent-soft), transparent 70%);
  opacity: 0;
  transition: opacity var(--dur-2) var(--ease-out);
  pointer-events: none;
}
.test-card:hover {
  border-color: var(--color-border-strong);
  box-shadow: var(--shadow-2);
  transform: translateY(-2px);
  text-decoration: none;
}
.test-card:hover::after {
  opacity: 1;
}
.test-card--passed {
  border-color: var(--color-success-line);
}
.test-card--failed {
  border-color: var(--color-danger-line);
}
.test-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--sp-2);
}
.test-card__icon {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border: 1px solid var(--color-accent-line);
  border-radius: var(--radius-md);
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
}
.test-card--blocked .test-card__icon {
  border-color: var(--color-border);
  background: var(--color-surface-3);
  color: var(--color-text-3);
}
.test-card__title {
  font-size: var(--fs-lg);
  font-weight: var(--fw-semibold);
}
.test-card__desc {
  /* H3: one shared clamp for every card, and it is a floor as well as a cap —
     the min-height reserves the same two lines even for a one-line description,
     so the Battery copy (three lines at desktop width) wraps instead of
     truncating while its neighbours show two. */
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: calc(var(--fs-sm) * 1.5 * 2);
  font-size: var(--fs-sm);
  line-height: 1.5;
  color: var(--color-text-3);
}
.test-card__foot {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  margin-top: auto;
  padding-top: var(--sp-2);
}
.test-card__eta {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
}
.test-card__go {
  margin-left: auto;
  color: var(--color-text-3);
  transition:
    transform var(--dur-2) var(--ease-out),
    color var(--dur-2) var(--ease-out);
}
.test-card:hover .test-card__go {
  color: var(--color-accent-text);
  transform: translate(2px, -2px);
}

/* ---------- device ---------- */
.device__note {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.device__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin: 0;
}
.device__row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--sp-3) var(--sp-4);
  border-bottom: 1px solid var(--color-border);
}
.device__row:not(:nth-child(3n + 1)) {
  border-left: 1px solid var(--color-border);
}
.device__row:nth-last-child(-n + 3) {
  border-bottom: none;
}
.device__row dt {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.device__row dd {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-sm);
  color: var(--color-text);
  overflow-wrap: anywhere;
}

/* ---------- footer ---------- */
.footer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--sp-3) var(--sp-6);
  padding-top: var(--sp-6);
  border-top: 1px solid var(--color-border);
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.footer__links {
  display: flex;
  gap: var(--sp-4);
  margin-left: auto;
  align-items: center;
}

/* ---------- dialog ---------- */
.dialog-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-overlay);
  display: grid;
  place-items: center;
  padding: var(--sp-4);
  background: var(--color-overlay);
  backdrop-filter: blur(3px);
}
.dialog {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  width: min(420px, 100%);
  padding: var(--sp-5);
  box-shadow: var(--shadow-3);
}
.dialog h2 {
  font-size: var(--fs-lg);
}
.dialog p {
  font-size: var(--fs-sm);
  color: var(--color-text-3);
}
.dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--sp-2);
  margin-top: var(--sp-2);
}

@media (prefers-reduced-motion: reduce) {
  .test-card:hover,
  .test-card:hover .test-card__go {
    transform: none;
  }
}
@media (max-width: 1100px) {
  .hero__inner {
    grid-template-columns: 1fr;
    padding-top: var(--sp-10);
  }
  .hero__visual {
    max-width: 420px;
    width: 100%;
    margin: 0 auto;
  }
  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-top: 0;
  }
}
@media (max-width: 640px) {
  .hero__inner {
    padding: var(--sp-8) var(--sp-4) var(--sp-8);
    gap: var(--sp-8);
  }
  .overview__body {
    padding: var(--sp-6) var(--sp-4) var(--sp-10);
  }
  .stats {
    grid-template-columns: 1fr;
  }
  .device__grid {
    grid-template-columns: 1fr;
  }
  .device__row:not(:nth-child(3n + 1)) {
    border-left: none;
  }
  .device__row:nth-last-child(-n + 3) {
    border-bottom: 1px solid var(--color-border);
  }
  .device__row:last-child {
    border-bottom: none;
  }
  .footer__links {
    margin-left: 0;
  }
}
</style>
