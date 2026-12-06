<template>
  <div class="profile-switch" :aria-label="t('profile.label')">
    <span class="profile-switch__label">{{ t('profile.label') }}:</span>
    <div class="profile-switch__options" role="group" :aria-label="t('profile.label')">
      <button
        v-for="opt in options"
        :key="opt.key"
        type="button"
        class="profile-switch__option"
        :class="{ 'profile-switch__option--on': opt.value === active }"
        :aria-pressed="opt.value === active"
        :data-testid="`profile-${opt.value}`"
        @click="setProfile(opt.value)"
      >
        {{ opt.label }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DeviceProfile } from '@/core/types'
import { profileLabelKey, useDeviceProfile } from './useDeviceProfile'

const { t } = useI18n()
// `override` is null in auto mode, which is exactly the "Auto" option.
const { detected, override, setProfile } = useDeviceProfile()
const active = computed<DeviceProfile | null>(() => override.value)

interface Option {
  /** null means "auto"; `key` is the non-null string form for :key. */
  value: DeviceProfile | null
  key: string
  label: string
}

const options = computed<Option[]>(() => [
  { value: 'phone', key: 'phone', label: t(profileLabelKey('phone')) },
  { value: 'tablet', key: 'tablet', label: t(profileLabelKey('tablet')) },
  { value: 'desktop', key: 'desktop', label: t(profileLabelKey('desktop')) },
  {
    value: null,
    key: 'auto',
    label: t('profile.auto', { profile: t(profileLabelKey(detected.value)) }),
  },
])
</script>

<style scoped>
.profile-switch {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  flex-wrap: wrap;
}
.profile-switch__label {
  font-size: var(--fs-2xs);
  font-weight: var(--fw-semibold);
  letter-spacing: var(--ls-wide);
  text-transform: uppercase;
  color: var(--color-text-3);
}
.profile-switch__options {
  display: inline-flex;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  overflow: hidden;
}
.profile-switch__option {
  padding: var(--sp-1) var(--sp-2-5);
  border: 0;
  border-right: 1px solid var(--color-border);
  background: var(--color-surface-1);
  color: var(--color-text-2);
  font: inherit;
  font-size: var(--fs-2xs);
  font-weight: var(--fw-medium);
  cursor: pointer;
  transition:
    background var(--dur-1) var(--ease-out),
    color var(--dur-1) var(--ease-out);
}
.profile-switch__option:last-child {
  border-right: 0;
}
.profile-switch__option:hover {
  background: var(--color-surface-2);
  color: var(--color-text);
}
.profile-switch__option--on {
  background: var(--color-accent);
  color: var(--color-accent-contrast, var(--color-surface-1));
  font-weight: var(--fw-semibold);
}
</style>
