<template>
  <div
    v-if="module"
    class="test-page"
  >
    <div
      v-if="guided.guided.value"
      class="guided-bar"
      aria-hidden="true"
    />

    <header class="test-page__header">
      <div class="test-page__eyebrow">
        {{ eyebrow }}
        <button
          v-if="guided.guided.value"
          type="button"
          class="test-page__stop-guided"
          @click="stopGuided"
        >
          {{ t('guided.stop', 'Stop guided check') }}
        </button>
      </div>
      <div class="test-page__title-row">
        <span class="test-page__icon-tile">
          <component
            :is="module.icon"
            :size="28"
          />
        </span>
        <div class="test-page__title-block">
          <h1 tabindex="-1">
            {{ t(module.titleKey) }}
          </h1>
          <div class="test-page__meta">
            <KitStatusBadge :status="status" />
            <span class="test-page__estimate">~{{ module.estimatedSeconds ?? 45 }} s</span>
          </div>
        </div>
        <div class="test-page__nav">
          <router-link
            v-if="prev"
            :to="`/test/${prev.id}`"
            class="test-page__nav-btn"
            :aria-label="`Previous test: ${t(prev.titleKey)}`"
          >
            <ChevronLeft :size="18" />
          </router-link>
          <router-link
            v-if="next"
            :to="`/test/${next.id}`"
            class="test-page__nav-btn"
            :aria-label="`Next test: ${t(next.titleKey)}`"
          >
            <ChevronRight :size="18" />
          </router-link>
        </div>
      </div>
    </header>

    <div
      v-if="!usable"
      class="test-page__empty"
    >
      <KitEmptyState
        :icon="module.icon"
        :title="t('capability.state.' + state)"
        :body="t('capability.help.' + state)"
      >
        <template #actions>
          <div class="test-page__empty-actions">
            <KitButton
              variant="primary"
              data-testid="skip-button"
              @click="skipModule"
            >
              {{ t('buttons.skip') }}
            </KitButton>
            <KitButton
              variant="ghost"
              @click="goBack"
            >
              {{ t('test.backToAll', 'Back to all tests') }}
            </KitButton>
          </div>
          <code
            v-if="state === 'insecure-context'"
            class="test-page__https-hint"
          >
            https://{{ locationHost }}{{ locationPath }}
          </code>
        </template>
      </KitEmptyState>
    </div>

    <component
      :is="component"
      v-else-if="component"
    />

    <div
      v-else
      class="test-page__loading"
      aria-busy="true"
    >
      <KitCard padding="lg">
        <div class="test-page__skeleton" />
      </KitCard>
    </div>
  </div>

  <div
    v-else
    class="test-page"
  >
    <KitEmptyState
      :icon="SearchX"
      :title="t('notFound.title')"
      :body="t('notFound.message')"
    >
      <template #actions>
        <KitButton
          variant="primary"
          to="/"
        >
          {{ t('home.goHome', 'Go home') }}
        </KitButton>
      </template>
    </KitEmptyState>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { getTestModule, getTestModules } from '@/core/registry'
import type { TestModule } from '@/core/types'
import type { Component } from 'vue'
import { getStatus, skip, enter as enterResult, leave as leaveResult } from '@/core/results'
import { useCapabilities } from '@/ui/shell/useCapabilities'
import { useGuided } from '@/ui/shell/useGuided'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCard from '@/ui/kit/KitCard.vue'
import KitEmptyState from '@/ui/kit/KitEmptyState.vue'
import KitStatusBadge from '@/ui/kit/KitStatusBadge.vue'
import { ChevronLeft, ChevronRight, SearchX } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const caps = useCapabilities()
const guided = useGuided()

const module = computed(() => getTestModule(String(route.params.id)))
const modules = getTestModules()
const idx = computed(() => modules.findIndex((m) => m.id === module.value?.id))
const prev = computed(() => (idx.value > 0 ? modules[idx.value - 1] : null))
const next = computed(() => (idx.value >= 0 && idx.value < modules.length - 1 ? modules[idx.value + 1] : null))

function moduleState(m: TestModule): string {
  if (m.capability && caps.states.value) {
    return caps.states.value[m.capability] ?? 'available'
  }
  return (m.isSupported?.() ?? true) ? 'available' : 'unsupported'
}

const state = computed(() => (module.value ? moduleState(module.value) : 'available'))
const usable = computed(() => {
  if (!module.value) return true
  const supported = module.value.isSupported?.() ?? true
  return supported && (state.value === 'available' || state.value === 'needs-permission' || state.value === 'not-detected')
})

const status = computed(() => (module.value ? getStatus(module.value.id) : 'pending'))

const component = shallowRef<Component | null>(null)
let loadToken = 0
watch(
  module,
  async (m) => {
    const token = ++loadToken
    component.value = null
    if (m) {
      if (m.isSupported?.() === false) {
        // treat as unsupported; empty state handles
      }
      if (usable.value) {
        const loaded = await m.component()
        if (token !== loadToken) return
        if (module.value?.id !== m.id) return
        component.value = (loaded as { default?: Component }).default ?? (loaded as Component)
      }
    }
  },
  { immediate: true },
)

// enter/leave
watch(
  () => route.params.id,
  (id, prevId) => {
    if (prevId) leaveResult(String(prevId))
    if (id) enterResult(String(id))
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (route.params.id) leaveResult(String(route.params.id))
})

const locationHost = typeof location !== 'undefined' ? location.host : ''
const locationPath = typeof location !== 'undefined' ? location.pathname : ''

function skipModule(): void {
  if (module.value) {
    skip(module.value.id)
    if (guided.guided.value) {
      const nextMod = modules.find((m) => {
        const s = getStatus(m.id)
        return m.id !== module.value!.id && s !== 'passed' && s !== 'failed' && s !== 'skipped'
      })
      if (nextMod) router.push(`/test/${nextMod.id}`)
      else router.push('/report')
    }
  }
}

function goBack(): void {
  router.push('/')
}

function stopGuided(): void {
  guided.stop()
}

const eyebrow = computed(() => {
  if (!module.value) return ''
  const categoryLabels: Record<string, string> = {
    input: t('categories.input'),
    av: t('categories.av'),
    display: t('categories.display'),
    system: t('categories.system'),
    performance: t('categories.performance'),
  }
  const cat = module.value.category ?? 'system'
  const label = categoryLabels[cat] ?? cat
  if (guided.guided.value) {
    return t('guided.step', { current: idx.value + 1, total: modules.length, category: label })
  }
  return t('test.eyebrow', { category: label, current: idx.value + 1, total: modules.length })
})

onMounted(() => {
  void caps.refresh()
})
</script>

<style scoped>
.test-page { display: flex; flex-direction: column; gap: var(--sp-6); width: 100%; }
.guided-bar {
  position: fixed; top: var(--topbar-h); left: 0; right: 0; height: 3px;
  background: var(--color-accent); z-index: var(--z-sticky);
}
.test-page__header { display: flex; flex-direction: column; gap: var(--sp-3); }
.test-page__eyebrow {
  display: flex; align-items: center; gap: var(--sp-3);
  font-size: var(--fs-sm); color: var(--color-text-3);
  text-transform: uppercase; letter-spacing: var(--ls-wide);
}
.test-page__stop-guided {
  font: inherit; font-size: var(--fs-xs);
  padding: var(--sp-1) var(--sp-2); border: 1px solid var(--color-border);
  border-radius: var(--radius-sm); background: transparent; color: var(--color-text-2);
  cursor: pointer;
}
.test-page__title-row {
  display: flex; align-items: center; gap: var(--sp-4); flex-wrap: wrap;
}
.test-page__icon-tile {
  width: 56px; height: 56px; flex-shrink: 0;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--color-accent-soft); color: var(--color-accent-text);
  border-radius: var(--radius-lg);
}
.test-page__title-block { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--sp-1); }
.test-page__title-block h1 { margin: 0; font-family: var(--font-display); font-size: var(--fs-3xl); font-weight: 700; }
.test-page__meta { display: flex; align-items: center; gap: var(--sp-3); }
.test-page__estimate { font-family: var(--font-mono); font-size: var(--fs-sm); color: var(--color-text-3); }
.test-page__nav { display: flex; gap: var(--sp-2); }
.test-page__nav-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: 36px; height: 36px; border: 1px solid var(--color-border);
  border-radius: var(--radius-sm); background: var(--color-surface-2);
  color: var(--color-text-2); text-decoration: none;
  transition: background var(--dur-1) var(--ease-out);
}
.test-page__nav-btn:hover { background: var(--color-surface-3); color: var(--color-text); }
.test-page__empty { width: 100%; }
.test-page__empty-actions { display: flex; gap: var(--sp-2); flex-wrap: wrap; margin-top: var(--sp-3); }
.test-page__https-hint {
  display: block; margin-top: var(--sp-3);
  padding: var(--sp-2) var(--sp-3);
  background: var(--color-surface-1); border: 1px solid var(--color-border);
  border-radius: var(--radius-sm); font-family: var(--font-mono); font-size: var(--fs-sm);
  word-break: break-all;
}
.test-page__loading { width: 100%; }
.test-page__skeleton { height: 12rem; background: var(--color-surface-2); border-radius: var(--radius-md); }
</style>
EOF