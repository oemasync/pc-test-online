<template>
  <div class="test-rail">
    <div class="test-rail__scroll">
      <section
        v-for="group in groups"
        :key="group.category"
        class="test-rail__group"
      >
        <h2 class="test-rail__title">
          {{ t(group.labelKey) }}
          <span class="test-rail__count">{{ doneIn(group.modules) }}/{{ group.modules.length }}</span>
        </h2>
        <router-link
          v-for="m in group.modules"
          :key="m.id"
          :to="`/test/${m.id}`"
          class="test-rail__row"
          :class="{
            'test-rail__row--active': m.id === activeId,
            'test-rail__row--blocked': !isUsable(m),
          }"
          :aria-current="m.id === activeId ? 'page' : undefined"
          @click="emit('navigate')"
        >
          <span class="test-rail__icon">
            <component
              :is="m.icon"
              :size="15"
            />
          </span>
          <span class="test-rail__text">
            <span class="test-rail__name">{{ t(m.titleKey) }}</span>
            <!-- U1: one "unavailable" wording, short enough never to truncate. -->
            <span
              v-if="!isUsable(m)"
              class="test-rail__sub"
              data-testid="rail-unavailable"
            >{{ t('capability.unavailable') }}</span>
          </span>
          <StatusLight
            :status="statusOf(m.id)"
            :data-testid="`status-light-${m.id}`"
            :data-status="statusOf(m.id)"
          />
        </router-link>
      </section>
    </div>

    <div class="test-rail__footer">
      <div class="test-rail__progress">
        <KitRing
          :progress="prog.ratio"
          :size="40"
          :stroke="4"
          :label="t('shell.progressLabel')"
        >
          <span class="test-rail__pct">{{ Math.round(prog.ratio * 100) }}</span>
        </KitRing>
        <div class="test-rail__progress-text">
          <strong>{{ t('shell.doneOf', { done: prog.done, total: prog.total }) }}</strong>
          <span>{{ t('shell.passedFailed', { passed: counts.passed, failed: counts.failed }) }}</span>
        </div>
      </div>
      <KitButton
        variant="primary"
        size="md"
        block
        to="/report"
        @click="emit('navigate')"
      >
        <template #leading>
          <FileBarChart :size="15" />
        </template>
        {{ t('report.viewReport') }}
      </KitButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { TestModule } from '@/core/types'
import { getStatus } from '@/core/results'
import { useModuleStates } from './useModuleStates'
import StatusLight from '@/ui/StatusLight.vue'
import KitButton from '@/ui/kit/KitButton.vue'
import KitRing from '@/ui/kit/KitRing.vue'
import { FileBarChart } from 'lucide-vue-next'

defineProps<{ activeId: string }>()
const emit = defineEmits<{ (e: 'navigate'): void }>()

const { t } = useI18n()
const { groups, isUsable, stateOf, statusOf, prog, counts } = useModuleStates()

function doneIn(list: TestModule[]): number {
  return list.filter((m) => {
    const s = getStatus(m.id)
    return s === 'passed' || s === 'failed' || s === 'skipped'
  }).length
}
</script>

<style scoped>
.test-rail {
  display: flex;
  flex-direction: column;
  /* U8: fill the sticky rail so the footer sits at the document bottom. */
  height: 100%;
  min-height: 0;
}
.test-rail__scroll {
  flex: 1;
  overflow-y: auto;
  padding: var(--sp-3) var(--sp-2) var(--sp-4);
}
.test-rail__group + .test-rail__group {
  margin-top: var(--sp-4);
}
.test-rail__title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--sp-2);
  margin-bottom: var(--sp-1);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-semibold);
  letter-spacing: var(--ls-wide);
  text-transform: uppercase;
  color: var(--color-text-3);
}
.test-rail__count {
  font-family: var(--font-mono);
  font-weight: var(--fw-medium);
  letter-spacing: 0;
  color: var(--color-text-3);
}
.test-rail__row {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--sp-2-5);
  min-height: 36px;
  padding: var(--sp-1) var(--sp-2);
  border-radius: var(--radius-sm);
  color: var(--color-text-2);
  font-size: var(--fs-sm);
  text-decoration: none;
  transition: background var(--dur-1) var(--ease-out), color var(--dur-1) var(--ease-out);
}
.test-rail__row:hover {
  background: var(--color-surface-3);
  color: var(--color-text);
  text-decoration: none;
}
.test-rail__row--active,
.test-rail__row--active:hover {
  background: var(--color-accent-soft);
  color: var(--color-text);
}
.test-rail__row--active::before {
  content: '';
  position: absolute;
  left: -8px;
  top: 8px;
  bottom: 8px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--color-accent);
}
.test-rail__icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 26px;
  height: 26px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface-1);
  color: var(--color-text-3);
}
.test-rail__row--active .test-rail__icon {
  border-color: var(--color-accent-line);
  color: var(--color-accent-text);
}
.test-rail__text {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  line-height: 1.25;
}
.test-rail__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: var(--fw-medium);
}
.test-rail__sub {
  font-size: var(--fs-2xs);
  /* U1: neutral, not a warning colour — "unavailable" is a fact, not a hazard. */
  color: var(--color-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.test-rail__row--blocked .test-rail__name {
  color: var(--color-text-3);
}
.test-rail__footer {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  padding: var(--sp-3);
  border-top: 1px solid var(--color-border);
  background: var(--color-surface-1);
}
.test-rail__progress {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
}
.test-rail__pct {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-semibold);
  color: var(--color-text-2);
}
.test-rail__progress-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.test-rail__progress-text strong {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--color-text);
}
</style>
