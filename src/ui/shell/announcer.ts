import { readonly, ref } from 'vue'

/**
 * A single polite live region for the whole app.
 *
 * Readouts that change continuously (meters, key counters) must not be live:
 * a screen reader would re-read them on every frame. Anything that genuinely
 * needs announcing — a verdict, a suggestion pill, a rejected action — goes
 * through `announce()` instead, which is rate limited so a burst of state
 * changes produces one announcement rather than one per change.
 */
const MIN_GAP_MS = 1000

const state = ref<{ id: number; text: string }>({ id: 0, text: '' })

let seq = 0
let lastAt = 0
let pending: string | null = null
let timer: ReturnType<typeof setTimeout> | null = null

function emit(text: string): void {
  lastAt = Date.now()
  pending = null
  // A fresh id lets the host re-announce a repeated message (identical text is
  // otherwise swallowed by assistive tech).
  state.value = { id: ++seq, text }
}

function flush(): void {
  timer = null
  if (pending === null) return
  emit(pending)
}

export function announce(text: string): void {
  if (!text) return
  const wait = MIN_GAP_MS - (Date.now() - lastAt)
  if (wait <= 0) {
    emit(text)
    return
  }
  // Latest message wins: a queued verdict is stale once a newer one exists.
  pending = text
  if (timer === null) timer = setTimeout(flush, wait)
}

/** Test seam: forget the rate-limit window and the queued message. */
export function resetAnnouncer(): void {
  if (timer !== null) clearTimeout(timer)
  timer = null
  pending = null
  lastAt = 0
  state.value = { id: 0, text: '' }
}

export function useAnnouncer() {
  return { message: readonly(state) }
}
