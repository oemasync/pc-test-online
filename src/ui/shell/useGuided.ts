import { readonly, ref } from 'vue'

const guided = ref(false)
try {
  guided.value = sessionStorage.getItem('pc-test-online:guided') === 'true'
} catch {
  // ignore
}

function persist(value: boolean): void {
  try {
    sessionStorage.setItem('pc-test-online:guided', String(value))
  } catch {
    // ignore
  }
}

export function useGuided() {
  function start(): void {
    guided.value = true
    persist(true)
  }
  function stop(): void {
    guided.value = false
    persist(false)
  }
  return { guided: readonly(guided), start, stop }
}
