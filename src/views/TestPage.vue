<template>
  <div v-if="module" class="test-page">
    <header class="tp-head">
      <div class="tp-head__crumbs">
        <router-link to="/">
          {{ t('nav.overview') }}
        </router-link>
        <ChevronRight class="tp-head__crumb-sep" :size="12" aria-hidden="true" />
        <span class="tp-head__crumb-category">{{ categoryLabel }}</span>
        <!-- M3: the separator belongs to the position crumb after it. An
             extra or hidden module has no position (idx < 0), so an
             unconditional chevron here dangled with nothing after it. -->
        <ChevronRight v-if="idx >= 0" class="tp-head__crumb-sep" :size="12" aria-hidden="true" />
        <!-- U4: an extra has no place in the flow, so it shows no
             "Test N of N" and no guided step. -->
        <span v-if="idx >= 0" class="tp-head__crumb-current">{{
          t('test.position', { current: idx + 1, total: list.length })
        }}</span>
        <output
          v-if="guided.guided.value && idx >= 0"
          class="tp-head__guided"
          aria-live="polite"
          aria-atomic="true"
        >
          <span class="tp-head__guided-dot" />
          {{ t('guided.step', { current: idx + 1, total: list.length }) }}
          <button type="button" class="tp-head__guided-stop" @click="guided.stop()">
            {{ t('guided.stop') }}
          </button>
        </output>
      </div>

      <div class="tp-head__row">
        <span class="tp-head__icon">
          <component :is="module.icon" :size="24" />
        </span>
        <div class="tp-head__title">
          <h1 tabindex="-1">
            {{ t(module.titleKey) }}
          </h1>
          <p>{{ t(module.descriptionKey) }}</p>
        </div>
        <div class="tp-head__meta">
          <!-- U1: a module that cannot run says "Unavailable" here too, the
               same neutral pill the rail and the stage row use. -->
          <KitBadge v-if="!usable" tone="neutral" data-testid="test-status">
            {{ t('capability.unavailable') }}
          </KitBadge>
          <KitStatusBadge v-else :status="status" data-testid="test-status" />
          <span class="tp-head__eta">
            <Timer :size="12" />~{{ module.estimatedSeconds ?? 45 }}s
          </span>
        </div>
        <!-- M1: a module hidden in the active profile still opens, shown like an
             extra: no position and no prev/next, with a note and a way back. -->
        <span v-if="hiddenHere" class="tp-head__hidden-note" data-testid="hidden-module-note">
          {{ t(notInCheckKey(profile)) }}
          <router-link to="/">{{ t('profile.backToOverview') }}</router-link>
        </span>
        <!-- U4: an extra is outside the flow, so it has no prev/next. -->
        <nav v-if="idx >= 0" class="tp-head__nav" :aria-label="t('test.navLabel')">
          <KitButton
            v-if="prev"
            variant="secondary"
            size="sm"
            :to="`/test/${prev.id}`"
            :aria-label="t('test.prevLabel', { name: t(prev.titleKey) })"
          >
            <template #leading>
              <ChevronLeft :size="14" />
            </template>
            <span class="tp-head__nav-text">{{ t(prev.titleKey) }}</span>
          </KitButton>
          <KitButton
            v-if="next"
            variant="secondary"
            size="sm"
            :to="`/test/${next.id}`"
            :aria-label="t('test.nextLabel', { name: t(next.titleKey) })"
          >
            <span class="tp-head__nav-text">{{ t(next.titleKey) }}</span>
            <template #trailing>
              <ChevronRight :size="14" />
            </template>
          </KitButton>
        </nav>
      </div>
    </header>

    <div v-if="!usable" class="tp-blocked" data-testid="module-unavailable">
      <!-- U1b: the header pill already says "Unavailable" once; the heading
           names the problem and the module's own reason is the body text. -->
      <KitEmptyState
        :icon="module.icon"
        :title="t(`capability.problem.${state}`, { name: t(module.titleKey) })"
        :body="t(`capability.help.${state}`)"
      >
        <template #actions>
          <KitButton variant="primary" data-testid="skip-button" @click="skipModule">
            <template #leading>
              <SkipForward :size="15" />
            </template>
            {{ t('test.skipThis') }}
          </KitButton>
          <KitButton variant="secondary" to="/">
            {{ t('test.backToAll') }}
          </KitButton>
        </template>
      </KitEmptyState>
      <div v-if="state === 'insecure-context'" class="tp-blocked__hint surface">
        <Lock :size="14" />
        <span>{{ t('test.httpsHint') }}</span>
        <code>https://{{ locationHost }}{{ locationPath }}</code>
      </div>
    </div>

    <component :is="component" v-else-if="component" :key="module.id" />

    <div v-else-if="loadError" class="tp-load-error" data-testid="module-load-error">
      <KitEmptyState
        :icon="SearchX"
        :title="t('test.loadError.title')"
        :body="t('test.loadError.body')"
      >
        <template #actions>
          <KitButton variant="primary" data-testid="module-retry" @click="retryLoad">
            <template #leading>
              <RotateCcw :size="15" />
            </template>
            {{ t('test.loadError.retry') }}
          </KitButton>
          <KitButton variant="secondary" to="/">
            {{ t('test.backToAll') }}
          </KitButton>
        </template>
      </KitEmptyState>
    </div>

    <div v-else class="tp-loading" aria-busy="true">
      <div class="tp-loading__block surface" />
      <div class="tp-loading__row">
        <div class="tp-loading__chip surface" />
        <div class="tp-loading__chip surface" />
        <div class="tp-loading__chip surface" />
      </div>
    </div>
  </div>

  <div v-else class="test-page">
    <KitEmptyState :icon="SearchX" :title="t('notFound.title')" :body="t('notFound.message')">
      <template #actions>
        <KitButton variant="primary" to="/">
          {{ t('test.backToAll') }}
        </KitButton>
      </template>
    </KitEmptyState>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'
import type { Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { handleRouterError } from '@/router'
import { getTestModule } from '@/core/registry'
import { isExtra, isVisible } from '@/core/order'
import { notInCheckKey } from '@/ui/shell/useDeviceProfile'
import { enter, getResult, leave, resume, skip } from '@/core/results'
import { useModuleStates } from '@/ui/shell/useModuleStates'
import { useGuided } from '@/ui/shell/useGuided'
import { showToast } from '@/ui/toast'
import type { TestModule } from '@/core/types'
import KitButton from '@/ui/kit/KitButton.vue'
import KitBadge from '@/ui/kit/KitBadge.vue'
import KitEmptyState from '@/ui/kit/KitEmptyState.vue'
import KitStatusBadge from '@/ui/kit/KitStatusBadge.vue'
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  RotateCcw,
  SearchX,
  SkipForward,
  Timer,
} from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const guided = useGuided()
// U4: prev/next and "Test N of N" walk the main flow only; an extra is not part
// of it, so it has no position and no neighbours.
const { caps, flow, profile, stateOf, isUsable, statusOf, nextUp } = useModuleStates()

const module = computed(() => getTestModule(String(route.params.id)))
const list = computed(() => flow.value)
const idx = computed(() => list.value.findIndex((m) => m.id === module.value?.id))
const prev = computed(() => (idx.value > 0 ? list.value[idx.value - 1] : undefined))
const next = computed(() =>
  idx.value >= 0 && idx.value < list.value.length - 1 ? list.value[idx.value + 1] : undefined,
)
// M1: a module hidden in the active profile still opens (never a 404) and is
// shown like an extra: no position, no prev/next, with a note and a way back.
const hiddenHere = computed(() => !!module.value && !isVisible(module.value, profile.value))
const state = computed(() => (module.value ? stateOf(module.value) : 'available'))
const usable = computed(() => (module.value ? isUsable(module.value) : true))
const status = computed(() => (module.value ? statusOf(module.value.id) : 'pending'))
// M1: placement, not category, decides the breadcrumb — gamepad/system/sensors
// are Extras on desktop, and a module hidden in this profile reads as one too.
const categoryLabel = computed(() =>
  t(
    module.value &&
      (isExtra(module.value, profile.value) || !isVisible(module.value, profile.value))
      ? 'categories.extras'
      : `categories.${module.value?.category ?? 'system'}`,
  ),
)

const locationHost = typeof location !== 'undefined' ? location.host : ''
const locationPath = typeof location !== 'undefined' ? location.pathname : ''

/* Lazy-load the module component with a staleness guard (fast prev/next navigation). */
const component = shallowRef<Component | null>(null)
const loadError = shallowRef(false)
let loadToken = 0

/** Import a module's chunk; on failure show a retry state, never a spinner. */
async function loadModule(m: TestModule, token: number): Promise<void> {
  try {
    const loaded = await m.component()
    if (token !== loadToken || module.value?.id !== m.id) return
    component.value = 'default' in loaded ? loaded.default : loaded
  } catch (err) {
    if (token !== loadToken || module.value?.id !== m.id) return
    // W5 review #1: the module chunk is imported here, not by the router, so the
    // router's one-shot reload never sees this failure. Reuse it, and when it
    // declines (second failure, or storage unavailable) show a retry state
    // instead of the skeleton, which used to spin forever.
    console.error('test module chunk failed to load', err)
    if (handleRouterError(err, { fullPath: route.fullPath })) return
    loadError.value = true
  }
}

watch(
  [module, usable],
  ([m, ok]) => {
    const token = ++loadToken
    component.value = null
    loadError.value = false
    if (!m || !ok) return
    loadModule(m, token).catch(() => undefined)
  },
  { immediate: true },
)

/** Re-run the module import after a chunk-load failure. */
function retryLoad(): void {
  const m = module.value
  if (!m) return
  const token = ++loadToken
  component.value = null
  loadError.value = false
  loadModule(m, token).catch(() => undefined)
}

/* Active-time bookkeeping. A module that is not usable (no camera, no gamepad…)
   must stay "not started" until the tester skips it, so `enter` only fires for
   modules that can actually run.

   Audit round 1 #4 / round 2 #1: `enter()` itself does leave()+re-enter() for an
   id that is already active and always increments `visits`, so the same id must
   not go through it twice. The cases are:
     - id changed        -> leave(previous id), enter(new id)
     - same id, ok false -> leave(id), stopping the clock while unusable
     - same id, ok true  -> resume(id): restart the clock, no new visit
                            (enter(id) only when the page opened unusable and this
                            is the first entry for that id)
   The last case matters because capability detection resolves asynchronously:
   `usable` goes false -> true for the id the tester is already on. */
function onModuleChange(id: unknown, ok: boolean, prevId: unknown): void {
  // U3: opening a test must not change its state — the clock runs, the status
  // stays "Not started" until the tester interacts or the module goes live.
  if (prevId) leave(String(prevId))
  if (id && ok) enter(String(id))
}

function onSameModuleUsable(id: unknown, ok: boolean, prevOk: unknown): void {
  if (!id) return
  if (prevOk && !ok) {
    leave(String(id))
    return
  }
  if (!prevOk && ok) {
    // The module can run again. Restart the clock without counting a visit —
    // unless this is the first entry for this id (the page opened while the
    // capability was still unknown), which does count one visit.
    const existing = getResult(String(id))
    if (existing?.visits === undefined) enter(String(id))
    else resume(String(id))
  }
}

watch(
  [() => route.params.id, usable],
  ([id, ok], prev) => {
    const prevId = Array.isArray(prev) ? prev[0] : undefined
    const prevOk = Array.isArray(prev) ? prev[1] : undefined
    const same = prevId !== undefined && prevId === String(id)
    if (!same) onModuleChange(id, ok, prevId)
    else onSameModuleUsable(id, ok, prevOk)
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  if (route.params.id) leave(String(route.params.id))
})

/* R3: `stateOf()` reports 'unknown' until capability detection resolves, so a
   page opened directly (or mounted without the shell) must kick detection off
   itself — otherwise it would sit on the unavailable block forever. App.vue does
   this too; a second refresh is idempotent. */
if (caps.states.value === null) caps.refreshInBackground()

function skipModule(): void {
  const m = module.value
  if (!m) return
  skip(m.id)
  showToast(t('toast.skipped', { name: t(m.titleKey) }))
  if (guided.guided.value) {
    const following = nextUp(m.id)
    const target = following ? `/test/${following.id}` : '/report'
    router.push(target).catch((err: unknown) => {
      console.error('guided advance navigation failed', err)
    })
  }
}
</script>

<style scoped>
.test-page {
  display: flex;
  flex-direction: column;
  gap: var(--sp-5);
  /* K5: the shared page container (max-width + --sp-6 padding), the same one
     overview / kit / report / 404 use, so the content edge lines up. */
  max-width: var(--content-max);
  margin: 0 auto;
  padding: var(--sp-5) var(--sp-6) 0;
}

/* ---------- header ---------- */
.tp-head {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}
.tp-head__hidden-note {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1-5);
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
}
.tp-head__hidden-note a {
  color: var(--color-accent-text);
  font-weight: var(--fw-semibold);
  text-decoration: none;
}
.tp-head__hidden-note a:hover {
  text-decoration: underline;
}
.tp-head__crumbs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--sp-1-5);
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.tp-head__crumbs a {
  /* Audit w5-a11y finding 5 (2.5.8): the link measured 55x18, under the 24px
     minimum in one axis. inline-flex + min-height grows the hit area to 24px
     without moving the text baseline. */
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  color: var(--color-text-3);
}
.tp-head__crumbs a:hover {
  color: var(--color-text);
}
.tp-head__crumb-current {
  font-family: var(--font-mono);
  color: var(--color-text-2);
}
.tp-head__crumb-sep {
  flex-shrink: 0;
}
.tp-head__guided {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  margin-left: auto;
  height: 24px;
  padding: 0 var(--sp-1) 0 var(--sp-2);
  border: 1px solid var(--color-accent-line);
  border-radius: var(--radius-pill);
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
  font-weight: var(--fw-medium);
}
.tp-head__guided-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-accent-text);
}
.tp-head__guided-stop {
  /* 24px keeps the control above the WCAG 2.5.8 target-size floor */
  height: 24px;
  min-height: 0;
  padding: 0 var(--sp-2);
  border: none;
  border-radius: var(--radius-pill);
  background: var(--color-surface-1);
  color: var(--color-text-2);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-semibold);
}
.tp-head__row {
  display: flex;
  align-items: center;
  gap: var(--sp-4);
  flex-wrap: wrap;
}
.tp-head__icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 48px;
  height: 48px;
  border-radius: var(--radius-lg);
  background: var(--gradient-brand-fill);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 10px 28px -12px rgba(0, 0, 0, 0.6);
}
.tp-head__title {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 320px;
}
.tp-head__title h1 {
  font-size: var(--fs-3xl);
  letter-spacing: var(--ls-tight);
}
.tp-head__title p {
  font-size: var(--fs-sm);
  color: var(--color-text-3);
  max-width: 70ch;
}
.tp-head__meta {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
}
.tp-head__eta {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1);
  height: 22px;
  padding: 0 var(--sp-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xs);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
}
.tp-head__nav {
  display: flex;
  gap: var(--sp-2);
  margin-left: auto;
}
.tp-head__nav-text {
  max-width: 14ch;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---------- blocked ---------- */
.tp-blocked {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  padding-bottom: var(--sp-12);
}
.tp-blocked__head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
/* U1b: the state wording lives in the empty state now, not in a second
   heading above the pill. */
.tp-blocked__hint {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--sp-2);
  padding: var(--sp-3) var(--sp-4);
  font-size: var(--fs-sm);
  color: var(--color-text-3);
}
.tp-blocked__hint code {
  padding: 2px var(--sp-2);
  border-radius: var(--radius-xs);
  background: var(--color-surface-3);
  color: var(--color-text);
  font-size: var(--fs-xs);
}

/* ---------- loading skeleton ---------- */
.tp-loading {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}
.tp-loading__block {
  height: 360px;
}
.tp-loading__row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--sp-3);
}
.tp-loading__chip {
  height: 84px;
}
.tp-loading__block,
.tp-loading__chip {
  background: linear-gradient(
    90deg,
    var(--color-surface-1) 0%,
    var(--color-surface-3) 50%,
    var(--color-surface-1) 100%
  );
  background-size: 200% 100%;
  animation: shimmer 1.4s linear infinite;
}
@keyframes shimmer {
  to {
    background-position: -200% 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tp-loading__block,
  .tp-loading__chip {
    animation: none;
  }
}
@media (max-width: 720px) {
  .test-page {
    padding: var(--sp-4) var(--sp-4) 0;
  }
  .tp-head__title h1 {
    font-size: var(--fs-2xl);
  }
  .tp-head__nav {
    width: 100%;
    justify-content: space-between;
    margin-left: 0;
  }
  .tp-head__guided {
    margin-left: 0;
  }
}
</style>
