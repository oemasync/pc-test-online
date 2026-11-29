import { readonly, ref } from 'vue'
import type { CapabilityId, CapabilityState } from '@/core/types'

const states = ref<Record<CapabilityId, CapabilityState> | null>(null)

export function useCapabilities() {
  async function refresh(): Promise<void> {
    try {
      const { detectCapabilities } = await import('@/core/environment')
      states.value = await detectCapabilities()
    } catch {
      states.value = null
    }
  }
  return { states: readonly(states), refresh }
}
