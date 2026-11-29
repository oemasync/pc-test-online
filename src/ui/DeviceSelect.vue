<template>
  <KitSelect
    class="device-select"
    :model-value="modelValue"
    :options="options"
    :label="t('deviceSelect.label')"
    @update:model-value="emit('update:modelValue', String($event))"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import KitSelect from '@/ui/kit/KitSelect.vue'

const { t } = useI18n()

const props = defineProps<{
  devices: MediaDeviceInfo[]
  modelValue: string
}>()

const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>()

const options = computed(() =>
  props.devices.map((d) => ({ value: d.deviceId, label: d.label || d.deviceId })),
)
</script>

<style scoped>
.device-select {
  min-width: 12rem;
}
</style>
EOF