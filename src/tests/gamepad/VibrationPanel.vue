<template>
  <div class="vp">
    <template v-if="supported">
      <div class="vp__buttons">
        <KitButton
          v-for="effect in effects"
          :key="effect.key"
          size="sm"
          variant="secondary"
          @click="emit('play', effect.key)"
        >
          {{ effect.label }}
        </KitButton>
      </div>
      <p
        v-if="tested"
        class="vp__note vp__note--ok"
      >
        {{ t('tests.gamepad.vibrationTested') }}
      </p>
      <p
        v-else-if="failed"
        class="vp__note vp__note--bad"
      >
        {{ t('tests.gamepad.vibrationFailed') }}
      </p>
    </template>
    <KitCallout
      v-else
      tone="neutral"
      :title="t('tests.gamepad.vibration')"
    >
      {{ t('tests.gamepad.vibrationUnsupported') }}
    </KitCallout>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import KitButton from '@/ui/kit/KitButton.vue';
import KitCallout from '@/ui/kit/KitCallout.vue';

const props = defineProps<{
    supported: boolean;
    tested: boolean;
    failed: boolean;
}>();

const emit = defineEmits<{
    (e: 'play', effect: 'weak' | 'strong' | 'pulse'): void;
}>();

const { t } = useI18n();

const effects = computed(() => [
    { key: 'weak' as const, label: t('tests.gamepad.vibrationWeak') },
    { key: 'strong' as const, label: t('tests.gamepad.vibrationStrong') },
    { key: 'pulse' as const, label: t('tests.gamepad.vibrationPulse') },
]);

void props;
</script>

<style scoped>
.vp {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
}
.vp__buttons {
    display: flex;
    gap: var(--sp-2);
    flex-wrap: wrap;
}
.vp__note {
    font-size: var(--fs-xs);
    margin: 0;
}
.vp__note--ok {
    color: var(--color-success);
}
.vp__note--bad {
    color: var(--color-danger);
}
</style>