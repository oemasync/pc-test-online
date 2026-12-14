<template>
  <div class="app" :class="{ 'app--workspace': isTestRoute }">
    <a class="skip-link" href="#main-content">{{ t('a11y.skipToContent') }}</a>

    <header class="topbar">
      <div class="topbar__left">
        <button
          v-if="isTestRoute && isMobile"
          type="button"
          class="icon-btn"
          :aria-label="drawerOpen ? t('shell.closeMenu') : t('shell.openMenu')"
          :aria-expanded="drawerOpen"
          aria-controls="app-drawer"
          @click="openDrawer"
        >
          <Menu :size="18" />
        </button>
        <router-link to="/" class="brand">
          <BrandMark />
        </router-link>
        <span class="topbar__divider" aria-hidden="true" />
        <nav class="tabs" :aria-label="t('shell.primaryNav')">
          <router-link
            to="/"
            class="tabs__item"
            :class="{ 'tabs__item--active': route.path === '/' }"
            :aria-label="t('nav.overview')"
          >
            <LayoutGrid :size="14" />
            <span class="tabs__label">{{ t('nav.overview') }}</span>
          </router-link>
          <router-link
            :to="testsLink"
            class="tabs__item"
            :class="{ 'tabs__item--active': isTestRoute }"
            :aria-label="t('nav.tests')"
          >
            <ListChecks :size="14" />
            <span class="tabs__label">{{ t('nav.tests') }}</span>
          </router-link>
          <router-link
            to="/report"
            class="tabs__item"
            :class="{ 'tabs__item--active': route.path.startsWith('/report') }"
            :aria-label="t('nav.report')"
          >
            <FileBarChart :size="14" />
            <span class="tabs__label">{{ t('nav.report') }}</span>
          </router-link>
        </nav>
      </div>

      <div class="topbar__right">
        <fieldset class="counters" :aria-label="t('shell.progressGroup')">
          <span class="counters__cell">
            <span class="counters__label">{{ t('shell.passed') }}</span>
            <span class="counters__num counters__num--ok">{{ counts.passed }}</span>
          </span>
          <span class="counters__cell">
            <span class="counters__label">{{ t('shell.failed') }}</span>
            <span class="counters__num" :class="{ 'counters__num--err': counts.failed > 0 }">{{
              counts.failed
            }}</span>
          </span>
          <span class="counters__cell">
            <span class="counters__label">{{ t('shell.left') }}</span>
            <span class="counters__num">{{ counts.left }}</span>
          </span>
        </fieldset>

        <label class="lang">
          <span class="visually-hidden">{{ t('header.language') }}</span>
          <Globe :size="14" aria-hidden="true" />
          <select v-model="locale">
            <option v-for="l in locales" :key="l" :value="l">{{ l.toUpperCase() }}</option>
          </select>
        </label>
        <button
          type="button"
          class="icon-btn"
          :aria-label="t('shell.themeLabel', { mode: t(`shell.theme.${theme}`) })"
          :title="t(`shell.theme.${theme}`)"
          @click="cycleTheme"
        >
          <component :is="themeIcon" :size="16" />
        </button>
        <a
          class="icon-btn"
          href="https://github.com/oemasync/pc-test-online"
          target="_blank"
          rel="noopener noreferrer"
          :aria-label="t('shell.github')"
        >
          <Github :size="16" />
        </a>
      </div>
      <div
        class="topbar__progress"
        :style="{ transform: `scaleX(${prog.ratio})` }"
        aria-hidden="true"
      />
    </header>

    <div class="app__body">
      <aside v-if="isTestRoute && !isMobile" class="rail" :aria-label="t('nav.tests')">
        <TestRail :active-id="activeId" @navigate="noop" />
      </aside>

      <main id="main-content" ref="mainRef" tabindex="-1" class="app__main">
        <RouterView v-slot="{ Component }">
          <Transition name="route" mode="out-in">
            <component :is="Component" />
          </Transition>
        </RouterView>
      </main>
    </div>

    <ToastHost />
    <AnnouncerHost />

    <Transition name="fade">
      <div v-if="drawerOpen" class="drawer-overlay" @click="closeDrawer" />
    </Transition>
    <Transition name="drawer">
      <dialog
        v-if="drawerOpen"
        id="app-drawer"
        ref="drawerRef"
        class="drawer"
        aria-modal="true"
        :aria-label="t('nav.tests')"
        @keydown="onDrawerKeydown"
      >
        <div class="drawer__header">
          <BrandMark />
          <button
            type="button"
            class="icon-btn"
            :aria-label="t('shell.closeMenu')"
            @click="closeDrawer"
          >
            <X :size="18" />
          </button>
        </div>
        <TestRail :active-id="activeId" @navigate="closeDrawer" />
      </dialog>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import type { DeviceProfile } from '@/core/types'
import { reportTitleKey, useDeviceProfile } from '@/ui/shell/useDeviceProfile'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { setLocale, type AppLocale } from '@/i18n'
import { attachVisibilityTracking } from '@/core/results'
import { useModuleStates } from '@/ui/shell/useModuleStates'
import BrandMark from '@/ui/shell/BrandMark.vue'
import TestRail from '@/ui/shell/TestRail.vue'
import { readStoredThemeMode, THEME_KEY, type ThemeMode } from '@/ui/shell/theme'
import ToastHost from '@/ui/shell/ToastHost.vue'
import AnnouncerHost from '@/ui/shell/AnnouncerHost.vue'
import { getTestModule } from '@/core/registry'
import {
  FileBarChart,
  Github,
  Globe,
  LayoutGrid,
  ListChecks,
  Menu,
  Monitor as MonitorIcon,
  Moon,
  Sun,
  X,
} from 'lucide-vue-next'

const { t, locale } = useI18n()
const locales = ['en', 'es'] as const satisfies readonly AppLocale[]
/** V9: the i18n locale is already the supported union; keep it typed. */
const activeLocale = computed<AppLocale>(() => (locale.value === 'es' ? 'es' : 'en'))
const route = useRoute()
const { caps, counts, prog, nextUp, flow } = useModuleStates()
const mainRef = ref<HTMLElement | null>(null)

const isTestRoute = computed(() => route.path.startsWith('/test/'))
const activeId = computed(() => (isTestRoute.value ? String(route.params.id ?? '') : ''))
const testsLink = computed(() => {
  if (isTestRoute.value) return route.path
  // U4: the header's Tests link follows the main flow, never an extra.
  const next = nextUp() ?? flow.value[0]
  return next ? `/test/${next.id}` : '/'
})

function noop(): void {
  /* rail links navigate by themselves */
}

/* ---------- theme ---------- */
const theme = ref<ThemeMode>('system')
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

function resolvedTheme(): 'dark' | 'light' {
  if (theme.value === 'system') return darkQuery.matches ? 'dark' : 'light'
  return theme.value
}
function applyTheme(): void {
  const resolved = resolvedTheme()
  document.documentElement.setAttribute('data-theme', resolved)
}
function onSchemeChange(): void {
  if (theme.value === 'system') applyTheme()
}
function cycleTheme(): void {
  const order: ThemeMode[] = ['system', 'dark', 'light']
  theme.value = order[(order.indexOf(theme.value) + 1) % order.length] ?? 'system'
}
const themeIcon = computed(() => {
  if (theme.value === 'system') return MonitorIcon
  return theme.value === 'dark' ? Moon : Sun
})
watch(theme, () => {
  applyTheme()
  try {
    localStorage.setItem(THEME_KEY, theme.value)
  } catch {
    /* storage unavailable */
  }
})

/* ---------- locale ---------- */
// V9: the union is the contract — no string→'en' coercion anywhere.
watch(activeLocale, (v) => setLocale(v))

/* ---------- M1: the meta description follows profile AND locale ---------- */
const { profile: deviceProfile } = useDeviceProfile()
const META_KEY: Record<DeviceProfile, 'app.metaDesktop' | 'app.metaPhone' | 'app.metaTablet'> = {
  desktop: 'app.metaDesktop',
  phone: 'app.metaPhone',
  tablet: 'app.metaTablet',
}
function syncMetaDescription(): void {
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute('content', t(META_KEY[deviceProfile.value]))
}
// Both inputs, one writer: a locale change must re-translate the description too.
watch([deviceProfile, activeLocale], syncMetaDescription, { immediate: true })

/* ---------- viewport ---------- */
const isMobile = ref(window.innerWidth < 960)
function onResize(): void {
  isMobile.value = window.innerWidth < 960
  if (!isMobile.value && drawerOpen.value) closeDrawer()
}

/* ---------- drawer ---------- */
const drawerOpen = ref(false)
const drawerRef = ref<HTMLElement | null>(null)
let drawerTrigger: HTMLElement | null = null
function focusables(): HTMLElement[] {
  const el = drawerRef.value
  return el ? Array.from(el.querySelectorAll<HTMLElement>('a[href],button:not([disabled])')) : []
}
function openDrawer(): void {
  drawerTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
  drawerOpen.value = true
  nextTick(() => focusables()[0]?.focus()).catch(() => undefined)
}
function closeDrawer(): void {
  if (!drawerOpen.value) return
  drawerOpen.value = false
  nextTick(() => drawerTrigger?.focus()).catch(() => undefined)
}
function onDrawerKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    e.preventDefault()
    closeDrawer()
    return
  }
  if (e.key !== 'Tab') return
  const list = focusables()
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

/* ---------- route focus ---------- */
watch(
  () => route.fullPath,
  () => {
    closeDrawer()
    // The h1 appears as soon as the route component renders, which on a slow
    // device (or a loaded one) can be well after the navigation tick: keep
    // looking for ~2s before giving up and leaving focus where it was.
    let tries = 40
    const attempt = (): void => {
      const main = mainRef.value
      const heading = main?.querySelector<HTMLElement>('h1')
      // 2.4.3: <Transition name="route" mode="out-in"> keeps the OUTGOING page in
      // the DOM for the 200ms leave. Focusing that h1 is worse than not focusing:
      // it unmounts a moment later and focus drops to <body>, and the retry
      // budget spent on it is gone before the incoming h1 ever mounts. Skip any
      // heading inside a leaving subtree and keep looking.
      const settled = heading && !heading.closest('.route-leave-active') ? heading : undefined
      if (settled) {
        settled.tabIndex = -1
        settled.focus({ preventScroll: true })
        return
      }
      tries -= 1
      if (tries > 0) {
        window.setTimeout(attempt, 50)
        return
      }
      // Last resort, only once the heading budget is spent: a page with no h1
      // at all (the "module not found" state) still has to take focus, or the
      // reader is left on the link that navigated away. A chunk that loads
      // slowly must still win with its own h1, so main is never a shortcut.
      main?.focus({ preventScroll: true })
    }
    nextTick(attempt).catch(() => undefined)
  },
)

/* ---------- document title ---------- */
const pageTitle = computed(() => {
  if (isTestRoute.value) {
    const mod = getTestModule(activeId.value)
    if (mod) return t(mod.titleKey)
  }
  // M3: the tab title follows the active profile, like the report heading.
  // A shared link opened in a different profile shows its own device in the
  // heading while the tab names the viewer's device — there is no cross-
  // component signal for the shared report's profile (see ReportPage).
  if (route.path === '/report') return t(reportTitleKey(deviceProfile.value))
  if (route.path === '/kit') return t('kit.title')
  if (route.path === '/') return t('nav.overview')
  return t('notFound.title')
})

watch(
  pageTitle,
  (title) => {
    document.title = `${title} · ${t('app.title')}`
  },
  { immediate: true },
)

/* ---------- lifecycle ---------- */
let stopVisibility: (() => void) | null = null
function onWindowFocus(): void {
  caps.refreshInBackground()
}

onMounted(() => {
  theme.value = readStoredThemeMode() ?? 'system'
  applyTheme()
  darkQuery.addEventListener('change', onSchemeChange)
  window.addEventListener('resize', onResize)
  window.addEventListener('focus', onWindowFocus)
  stopVisibility = attachVisibilityTracking()
  setLocale(activeLocale.value)
  caps.refreshInBackground()
})

onUnmounted(() => {
  darkQuery.removeEventListener('change', onSchemeChange)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('focus', onWindowFocus)
  stopVisibility?.()
})
</script>

<style scoped>
.app {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

/* ---------- top bar ---------- */
.topbar {
  position: sticky;
  top: 0;
  z-index: var(--z-sticky);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-4);
  height: var(--topbar-h);
  padding: 0 var(--sp-4);
  background: color-mix(in srgb, var(--color-bg) 82%, transparent);
  backdrop-filter: saturate(160%) blur(14px);
  -webkit-backdrop-filter: saturate(160%) blur(14px);
  border-bottom: 1px solid var(--color-border);
}
.topbar__left,
.topbar__right {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  min-width: 0;
}
.topbar__divider {
  width: 1px;
  height: 20px;
  margin: 0 var(--sp-1);
  background: var(--color-border-strong);
}
.topbar__progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  background: var(--gradient-brand);
  transform-origin: left center;
  transition: transform var(--dur-4) var(--ease-out);
}
.brand {
  display: inline-flex;
  align-items: center;
  border-radius: var(--radius-sm);
  text-decoration: none;
  color: var(--color-text);
}
.brand:hover {
  text-decoration: none;
}

/* Iris-style tab pills */
.tabs {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-2);
}
.tabs__item {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1-5);
  height: 28px;
  padding: 0 var(--sp-2-5);
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  color: var(--color-text-3);
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  text-decoration: none;
  transition:
    color var(--dur-1) var(--ease-out),
    background var(--dur-1) var(--ease-out);
}
.tabs__item:hover {
  color: var(--color-text);
  background: var(--color-surface-3);
  text-decoration: none;
}
.tabs__item--active,
.tabs__item--active:hover {
  color: var(--color-text);
  background: var(--color-surface-1);
  border-color: var(--color-border-strong);
  box-shadow: var(--shadow-1);
}

/* Iris-style counter strip */
.counters {
  /* native <fieldset> (was role=group): reset UA border/padding/min-width */
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
  display: flex;
  align-items: stretch;
  height: 30px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  overflow: hidden;
  margin-right: var(--sp-2);
}
.counters__cell {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  padding: 0 var(--sp-2-5);
  font-size: var(--fs-xs);
}
.counters__cell + .counters__cell {
  border-left: 1px solid var(--color-border);
}
.counters__label {
  color: var(--color-text-3);
}
.counters__num {
  font-family: var(--font-mono);
  font-weight: var(--fw-semibold);
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
}
.counters__num--ok {
  color: var(--color-success);
}
.counters__num--err {
  color: var(--color-danger);
}

.icon-btn {
  display: inline-grid;
  place-items: center;
  width: 32px;
  height: 32px;
  min-height: 0;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-3);
  cursor: pointer;
  text-decoration: none;
  transition:
    color var(--dur-1) var(--ease-out),
    background var(--dur-1) var(--ease-out);
}
.icon-btn:hover {
  color: var(--color-text);
  background: var(--color-surface-3);
  text-decoration: none;
}

.lang {
  position: relative;
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding-left: var(--sp-2);
  border-radius: var(--radius-sm);
  color: var(--color-text-3);
}
.lang:hover {
  background: var(--color-surface-3);
  color: var(--color-text);
}
.lang select {
  height: 32px;
  /* U7: the 390px top bar measured this select at 28px wide. */
  min-width: 32px;
  min-height: 0;
  padding: 0 var(--sp-2) 0 var(--sp-1);
  border: none;
  background: transparent;
  color: inherit;
  font-size: var(--fs-xs);
  font-weight: var(--fw-semibold);
  appearance: none;
  cursor: pointer;
}
.lang select:hover {
  background: transparent;
}

/* ---------- body ---------- */
.app__body {
  flex: 1;
  display: flex;
  min-height: 0;
  /* U8: the body box grows with a tall page; the sticky rail inside it is
     `align-self: stretch`-like (height: auto + sticky) so its background
     reaches the document bottom instead of stopping at the first viewport. */
  align-items: stretch;
}
.rail {
  position: sticky;
  top: var(--topbar-h);
  /* U8: auto height + sticky pins the rail for the scroll and lets its
     background run to the bottom of a page taller than the viewport. */
  height: auto;
  align-self: stretch;
  flex: 0 0 var(--rail-w);
  width: var(--rail-w);
  border-right: 1px solid var(--color-border);
  background: var(--color-bg);
}
/* the rail's own scroll area must not exceed the viewport it is pinned in */
.rail > * {
  max-height: calc(100vh - var(--topbar-h));
}
.app__main {
  flex: 1;
  min-width: 0;
  outline: none;
}

/* ---------- drawer ---------- */
.drawer-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-overlay);
  background: var(--color-overlay);
  backdrop-filter: blur(2px);
}
.drawer {
  /* native <dialog>: drop UA margins/padding/max-width, keep the fixed panel */
  margin: 0;
  padding: 0;
  max-width: none;
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: calc(var(--z-overlay) + 1);
  display: flex;
  flex-direction: column;
  width: min(86vw, 320px);
  background: var(--color-bg);
  border-right: 1px solid var(--color-border);
  box-shadow: var(--shadow-3);
}
.drawer__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: var(--topbar-h);
  padding: 0 var(--sp-3) 0 var(--sp-4);
  border-bottom: 1px solid var(--color-border);
}

/* ---------- transitions ---------- */
.route-enter-active,
.route-leave-active {
  transition:
    opacity var(--dur-2) var(--ease-out),
    transform var(--dur-2) var(--ease-out);
}
.route-enter-from {
  opacity: 0;
  transform: translateY(6px);
}
.route-leave-to {
  opacity: 0;
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--dur-2) var(--ease-out);
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
.drawer-enter-active,
.drawer-leave-active {
  transition: transform var(--dur-3) var(--ease-out);
}
.drawer-enter-from,
.drawer-leave-to {
  transform: translateX(-100%);
}

@media (prefers-reduced-motion: reduce) {
  .route-enter-from {
    transform: none;
  }
  .drawer-enter-from,
  .drawer-leave-to {
    transform: none;
    opacity: 0;
  }
}

@media (max-width: 1180px) {
  .counters {
    display: none;
  }
}
@media (max-width: 720px) {
  .topbar {
    padding: 0 var(--sp-2);
    gap: var(--sp-2);
  }
  .topbar__divider {
    display: none;
  }
  .tabs__label {
    display: none;
  }
  .tabs__item {
    padding: 0 var(--sp-2);
  }
}
/* U7: every top-bar target stays ≥ 32px down to 390px. */
@media (max-width: 639px) {
  /* at 390px the tab strip ran into the language control (tabs right 256.6,
     lang left 256.3). The wordmark stays; the decorative "online" tag and
     the control padding are what free the room. */
  /* the tag lives in BrandMark's own scope, so it needs :deep() from here */
  :deep(.brand-mark__tag) {
    display: none;
  }
  .lang {
    padding-left: 0;
  }
  .tabs__item {
    min-width: 32px;
    min-height: 32px;
    height: 32px;
    justify-content: center;
    padding: 0 var(--sp-1-5);
  }
  .icon-btn {
    width: 32px;
    height: 32px;
  }
}
@media print {
  .topbar,
  .rail,
  .drawer,
  .drawer-overlay {
    display: none !important;
  }
}
</style>
