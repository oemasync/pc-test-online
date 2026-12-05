import { onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

/** Photosensitivity gate shared by every fullscreen sub-test. */
export function useDisplayWarning() {
  const { t } = useI18n()
  const acknowledged = ref(false)
  function acknowledge(): void {
    acknowledged.value = true
  }
  onUnmounted(() => {
    acknowledged.value = false
  })
  return { t, acknowledged, acknowledge }
}
