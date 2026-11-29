import { ref } from 'vue'

export interface Toast {
  id: number
  message: string
  tone?: string
}

const MAX_VISIBLE = 3
const toasts = ref<Toast[]>([])
let counter = 0

export function useToasts() {
  return toasts
}

export function showToast(message: string, tone = 'info'): number {
  const id = ++counter
  const next = [...toasts.value, { id, message, tone }]
  toasts.value = next.slice(-MAX_VISIBLE)
  window.setTimeout(() => removeToast(id), 3500)
  return id
}

export function removeToast(id: number): void {
  toasts.value = toasts.value.filter((t) => t.id !== id)
}
