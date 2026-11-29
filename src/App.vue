<template>
  <div class="app">
    <a
      class="skip-link"
      href="#main-content"
    >{{ t('a11y.skipToContent') }}</a>

    <header class="topbar">
      <div class="topbar__left">
        <router-link
          to="/"
          class="topbar__brand"
        >
          <BrandMark />
        </router-link>
      </div>

      <div class="topbar__center">
        <template v-if="isTestRoute">
          <KitRing
            :progress="prog.ratio"
            :size="28"
            :stroke="3"
            :label="'Progress'"
          />
          <span class="topbar__progress-text">{{ prog.done }} / {{ prog.total }} tests</span>
          <KitButton
            v-if="prog.done > 0"
            variant="ghost"
            size="sm"
            to="/report"
          >
            {{ t('report.viewReport', 'View report') }}
          </KitButton>
        </template>
      </div>

      <div class="topbar__right">
        <button
          v-if="isTestRoute && isMobile"
          type="button"
          class="topbar__icon-btn"
          aria-label="Open test menu"
          @click="openDrawer"
        >
          <Menu :size="18" />
        </button>

        <select
          v-model="locale"
          class="topbar__lang"
          aria-label="language"
        >
          <option
            v-for="l in locales"
            :key="l"
            :value="l"
          >
            {{ l.toUpperCase() }}
          </option>
        </select>

        <button
          type="button"
          class="topbar__icon-btn"
          :aria-label="themeAriaLabel"
          @click="cycleTheme"
        >
          <component
            :is="themeIcon"
            :size="18"
          />
        </button>

        <a
          class="topbar__icon-btn"
          href="https://github.com/oemasync/pc-test-online"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Source code on GitHub"
        >
          <Github :size="18" />
        </a>
      </div>
    </header>

    <div class="app__body">
      <aside
        v-if="isTestRoute && !isMobile"
        class="rail"
        aria-label="Tests"
      >
        <div class="rail__scroll">
          <div
            v-for="group in groups"
            :key="group.key"
            class="rail__group"
          >
            <h3 class="rail__group-title">
              {{ t(group.labelKey) }}
            </h3>
            <router-link
              v-for="m in group.modules"
              :key="m.id"
              :to="`/test/${m.id}`"
              class="rail__row"
              :class="{ 'rail__row--active': route.params.id === m.id, 'rail__row--unusable': !usable(m) }"
            >
              <span class="rail__icon-tile">
                <component
                  :is="m.icon"
                  :size="16"
                />
              </span>
              <span class="rail__title">{{ t(m.titleKey) }}</span>
              <span
                v-if="!usable(m)"
                class="rail__lock"
              >
                <Lock
                  v-if="moduleState(m) === 'insecure-context' || moduleState(m) === 'denied'"
                  :size="12"
                />
                <Ban
                  v-else
                  :size="12"
                />
              </span>
              <span class="rail__status">
                <StatusLight
                  :status="status(m.id)"
                  :data-testid="`status-light-${m.id}`"
                  :data-status="status(m.id)"
                />
              </span>
            </router-link>
          </div>
        </div>
        <div class="rail__footer">
          <KitCard
            padding="sm"
            tone="raised"
          >
            <div class="rail__footer-inner">
              <KitRing
                :progress="prog.ratio"
                :size="44"
                :stroke="4"
                :label="'Progress'"
              />
              <div class="rail__footer-text">
                <strong>{{ prog.done }} of {{ prog.total }} done</strong>
              </div>
              <KitButton
                variant="primary"
                block
                to="/report"
              >
                {{ t('report.viewReport', 'View report') }}
              </KitButton>
            </div>
          </KitCard>
        </div>
      </aside>

      <main
        id="main-content"
        ref="mainRef"
        tabindex="-1"
        class="app__main"
      >
        <div class="content-wrap">
          <RouterView v-slot="{ Component }">
            <Transition
              name="route"
              mode="out-in"
            >
              <component :is="Component" />
            </Transition>
          </RouterView>
        </div>
      </main>
    </div>

    <ToastHost />

    <div
      v-if="drawerOpen"
      class="drawer-overlay"
      @click="closeDrawer"
    />
    <div
      v-if="drawerOpen"
      ref="drawerRef"
      class="drawer"
      role="dialog"
      aria-modal="true"
      aria-label="Tests"
    >
      <div class="drawer__header">
        <BrandMark />
        <button
          type="button"
          class="topbar__icon-btn"
          aria-label="Close"
          @click="closeDrawer"
        >
          <X :size="18" />
        </button>
      </div>
      <div class="drawer__scroll">
        <div
          v-for="group in groups"
          :key="group.key"
          class="rail__group"
        >
          <h3 class="rail__group-title">
            {{ t(group.labelKey) }}
          </h3>
          <router-link
            v-for="m in group.modules"
            :key="m.id"
            :to="`/test/${m.id}`"
            class="rail__row"
            :class="{ 'rail__row--active': route.params.id === m.id, 'rail__row--unusable': !usable(m) }"
            @click="closeDrawer"
          >
            <span class="rail__icon-tile">
              <component
                :is="m.icon"
                :size="16"
              />
            </span>
            <span class="rail__title">{{ t(m.titleKey) }}</span>
            <span class="rail__status">
              <StatusLight
                :status="status(m.id)"
                :data-testid="`status-light-${m.id}`"
                :data-status="status(m.id)"
              />
            </span>
          </router-link>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import type { TestModule } from '@/core/types'
import { getStatus, progress, attachVisibilityTracking } from '@/core/results'
import { useCapabilities } from '@/ui/shell/useCapabilities'
import BrandMark from '@/ui/shell/BrandMark.vue'
import StatusLight from '@/ui/StatusLight.vue'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCard from '@/ui/kit/KitCard.vue'
import KitRing from '@/ui/kit/KitRing.vue'
import ToastHost from '@/ui/shell/ToastHost.vue'
import {
  Menu, X, Lock, Ban, Github, Sun, Moon, Monitor as MonitorIcon,
} from 'lucide-vue-next'

const { t, locale } = useI18n()
let setLocale: ((l: 'en' | 'es') => void) | null = null
const locales = ['en', 'es'] as const
const modules = ref<TestModule[]>([])
const route = useRoute()
const mainRef = ref<HTMLElement | null>(null)

const caps = useCapabilities()

const theme = ref<'system' | 'dark' | 'light'>('system')
const resolvedTheme = ref<'dark' | 'light'>('dark')

function applyTheme() {
  const resolved = theme.value === 'system'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : theme.value
  resolvedTheme.value = resolved
  document.documentElement.setAttribute('data-theme', resolved)
}

const mq = window.matchMedia('(prefers-color-scheme: dark)')
function onMqChange() { if (theme.value === 'system') applyTheme() }
mq.addEventListener('change', onMqChange)

onMounted(async () => {
  const m = await import('@/i18n')
  setLocale = m.setLocale
  setLocale!(locale.value as 'en' | 'es')
  try {
    const stored = localStorage.getItem('pc-test-online:theme')
    if (stored === 'system' || stored === 'dark' || stored === 'light') theme.value = stored as 'system' | 'dark' | 'light'
  } catch { /* ignore */ }
  applyTheme()
  void caps.refresh()
  const cleanupVis = attachVisibilityTracking()
  ;(window as unknown as { __visCleanup?: () => void }).__visCleanup = cleanupVis
  window.addEventListener('focus', () => void caps.refresh())
})

onUnmounted(() => {
  mq.removeEventListener('change', onMqChange)
  const c = (window as unknown as { __visCleanup?: () => void }).__visCleanup
  if (typeof c === 'function') c()
  window.removeEventListener('focus', () => void caps.refresh())
})

watch(locale, (v) => { if (setLocale) setLocale(v as 'en' | 'es') })
watch(theme, () => {
  applyTheme()
  try { localStorage.setItem('pc-test-online:theme', theme.value) } catch { /* ignore */ }
})

function cycleTheme() {
  const order: ('system' | 'dark' | 'light')[] = ['system', 'dark', 'light']
  const i = order.indexOf(theme.value)
  theme.value = order[(i + 1) % order.length]!
}

const themeIcon = computed(() => {
  if (theme.value === 'system') return MonitorIcon
  if (theme.value === 'dark') return Moon
  return Sun
})
const themeAriaLabel = computed(() => `Theme: ${theme.value}. Click to change.`)

const isTestRoute = computed(() => route.path.startsWith('/test/'))
const isMobile = ref(window.innerWidth < 900)
function updateMobile() { isMobile.value = window.innerWidth < 900 }
onMounted(async () => {
  window.addEventListener('resize', updateMobile)
  const { getTestModules } = await import('@/core/registry')
  modules.value = getTestModules()
})
onUnmounted(() => window.removeEventListener('resize', updateMobile))

const prog = computed(() => progress(modules.value.map((m) => m.id)))

const groups = computed(() => {
  const cats = [
    { key: 'input', labelKey: 'categories.input', category: 'input' },
    { key: 'av', labelKey: 'categories.av', category: 'av' },
    { key: 'display', labelKey: 'categories.display', category: 'display' },
    { key: 'system', labelKey: 'categories.system', category: 'system' },
    { key: 'performance', labelKey: 'categories.performance', category: 'performance' },
  ]
  return cats.map((c) => ({
    ...c,
    modules: modules.value.filter((m) => (m.category ?? 'system') === c.category),
  })).filter((g) => g.modules.length > 0)
})

function status(id: string) { return getStatus(id) }

function moduleState(m: TestModule): string {
  if (m.capability && caps.states.value) {
    return caps.states.value[m.capability] ?? 'available'
  }
  return (m.isSupported?.() ?? true) ? 'available' : 'unsupported'
}

function usable(m: TestModule): boolean {
  const st = moduleState(m)
  const supported = m.isSupported?.() ?? true
  return supported && (st === 'available' || st === 'needs-permission' || st === 'not-detected')
}

const drawerOpen = ref(false)
const drawerRef = ref<HTMLElement | null>(null)
let triggerEl: HTMLElement | null = null
function openDrawer() {
  triggerEl = document.activeElement as HTMLElement
  drawerOpen.value = true
  nextTick(() => {
    const el = drawerRef.value
    if (!el) return
    const focusable = Array.from(el.querySelectorAll<HTMLElement>('a,button,[tabindex]:not([tabindex="-1"])'))
    if (focusable.length) focusable[0]?.focus()
  })
}
function closeDrawer() {
  drawerOpen.value = false
  nextTick(() => { triggerEl?.focus() })
}
function onKeydown(e: KeyboardEvent) {
  if (!drawerOpen.value) return
  if (e.key === 'Escape') { closeDrawer(); return }
  if (e.key !== 'Tab') return
  const el = drawerRef.value
  if (!el) return
  const focusable = Array.from(el.querySelectorAll<HTMLElement>('a,button,[tabindex]:not([tabindex="-1"])'))
  if (focusable.length === 0) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (!first || !last) return
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
}
onMounted(() => document.addEventListener('keydown', onKeydown))
onUnmounted(() => document.removeEventListener('keydown', onKeydown))

function focusPageHeading() {
  const main = mainRef.value
  const heading = (main?.querySelector('h1') ?? null) as HTMLElement | null
  const target = heading ?? main
  if (!target || !target.isConnected) return
  target.tabIndex = -1
  target.focus()
}

watch(() => route.fullPath, () => {
  void nextTick().then(() => {
    const attempt = (remaining: number): void => {
      if (remaining <= 0) return
      const main = mainRef.value
      const heading = (main?.querySelector('h1') ?? null) as HTMLElement | null
      if (!main || !heading) { window.setTimeout(() => attempt(remaining - 1), 16); return }
      focusPageHeading()
    }
    attempt(10)
  })
})
</script>

<style>
.app { display: flex; flex-direction: column; min-height: 100vh; background: var(--color-bg); color: var(--color-text); }
.skip-link { position: absolute; top: -40px; left: 0; padding: var(--sp-2) var(--sp-4); background: var(--color-bg); color: var(--color-accent-text); z-index: 100; transition: top var(--dur-1) var(--ease-out); }
.skip-link:focus { top: 0; }

.topbar {
  position: sticky; top: 0; z-index: var(--z-sticky);
  height: var(--topbar-h);
  display: flex; align-items: center; justify-content: space-between;
  gap: var(--sp-4);
  padding: 0 var(--sp-4);
  background: color-mix(in srgb, var(--color-surface-1) 85%, transparent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--color-border);
}
.topbar__left, .topbar__right { display: flex; align-items: center; gap: var(--sp-3); }
.topbar__center { display: flex; align-items: center; gap: var(--sp-3); }
@media (max-width: 899px) { .topbar__center { display: none; } }
.topbar__brand { display: inline-flex; text-decoration: none; }
.topbar__progress-text { font-size: var(--fs-sm); color: var(--color-text-2); font-variant-numeric: tabular-nums; }
.topbar__icon-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 32px; height: 32px; border: none; background: transparent;
  color: var(--color-text-2); border-radius: var(--radius-sm); cursor: pointer;
  transition: background var(--dur-1) var(--ease-out), color var(--dur-1) var(--ease-out);
}
.topbar__icon-btn:hover { background: var(--color-surface-2); color: var(--color-text); }
.topbar__icon-btn:focus-visible { box-shadow: var(--focus-ring); outline: none; }
.topbar__lang {
  font: inherit; font-size: var(--fs-sm);
  padding: var(--sp-1) var(--sp-2); border: 1px solid var(--color-border);
  border-radius: var(--radius-sm); background: var(--color-surface-2);
  color: var(--color-text); min-height: 32px;
}

.app__body { display: flex; flex: 1; min-width: 0; }
.rail {
  width: var(--rail-w); flex-shrink: 0;
  position: sticky; top: var(--topbar-h);
  height: calc(100vh - var(--topbar-h));
  display: flex; flex-direction: column;
  background: var(--color-surface-1);
  border-right: 1px solid var(--color-border);
  overflow: hidden;
}
.rail__scroll { flex: 1; overflow-y: auto; padding: var(--sp-3) var(--sp-2); }
.rail__group { margin-bottom: var(--sp-4); }
.rail__group-title {
  font-size: var(--fs-xs); text-transform: uppercase; letter-spacing: var(--ls-wide);
  color: var(--color-text-2); margin: 0 0 var(--sp-2) var(--sp-2); font-weight: 600;
}
.rail__row {
  display: flex; align-items: center; gap: var(--sp-2);
  padding: var(--sp-2); border-radius: var(--radius-sm);
  text-decoration: none; color: inherit; min-height: 36px;
  border-left: 2px solid transparent;
  transition: background var(--dur-1) var(--ease-out);
}
.rail__row:hover { background: var(--color-surface-2); }
.rail__row--active { background: var(--color-accent-soft); border-left-color: var(--color-accent); }
.rail__row--unusable { opacity: 1; }
.rail__row--unusable .rail__title { color: var(--color-text-2); }
.rail__row--unusable .rail__icon-tile { opacity: 0.55; }
.rail__icon-tile {
  width: 32px; height: 32px; flex-shrink: 0;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--color-surface-2); border-radius: var(--radius-sm);
  color: var(--color-text-2);
}
.rail__title { flex: 1; font-size: var(--fs-sm); }
.rail__lock { color: var(--color-text-3); }
.rail__status { flex-shrink: 0; }
.rail__footer { padding: var(--sp-3); border-top: 1px solid var(--color-border); }
.rail__footer-inner { display: flex; flex-direction: column; gap: var(--sp-3); align-items: center; }
.rail__footer-text { font-size: var(--fs-sm); color: var(--color-text-2); }

.app__main { flex: 1; padding: var(--sp-8) var(--sp-4); min-width: 0; display: flex; justify-content: center; }
.content-wrap { width: 100%; max-width: var(--content-max); }

.drawer-overlay { position: fixed; inset: 0; background: var(--color-overlay); z-index: var(--z-overlay); }
.drawer {
  position: fixed; top: 0; left: 0; bottom: 0; width: 85%; max-width: 320px;
  background: var(--color-surface-1); z-index: var(--z-toast);
  display: flex; flex-direction: column;
  animation: slideIn var(--dur-3) var(--ease-out);
}
@keyframes slideIn { from { transform: translateX(-100%); } to { transform: translateX(0); } }
@media (prefers-reduced-motion: reduce) { .drawer { animation: none; } }
.drawer__header { display: flex; align-items: center; justify-content: space-between; padding: var(--sp-4); border-bottom: 1px solid var(--color-border); }
.drawer__scroll { flex: 1; overflow-y: auto; padding: var(--sp-3) var(--sp-2); }

.route-enter-active, .route-leave-active { transition: opacity var(--dur-2) var(--ease-out), transform var(--dur-2) var(--ease-out); }
.route-enter-from { opacity: 0; transform: translateY(8px); }
.route-leave-to { opacity: 0; transform: translateY(-8px); }
@media (prefers-reduced-motion: reduce) {
  .route-enter-from, .route-leave-to { transform: none; }
}

@media (max-width: 640px) { .app__main { padding: var(--sp-4); } }
</style>
EOF
echo written