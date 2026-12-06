import { onMounted, onUnmounted, ref, type Ref } from 'vue'

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void
}

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => Promise<void> | void
}

/**
 * Request fullscreen on a target element, tolerating the prefixed variants and
 * reporting (never throwing) when the API is missing or the browser refuses.
 */
export function useFullscreen(target: Ref<HTMLElement | null> | (() => HTMLElement | null)) {
  const unavailable = ref(false)
  const active = ref(false)
  /**
   * D2: true when the element has no fullscreen API at all (iPhone Safari) and
   * the caller is covering the viewport with a fixed overlay instead. The
   * overlay is not a browser fullscreen, so the UI says how to hide the bars.
   */
  const fallback = ref(false)

  function resolveTarget(): HTMLElement | null {
    return typeof target === 'function' ? target() : target.value
  }

  async function request(): Promise<void> {
    const element = resolveTarget() as FullscreenElement | null
    if (!element) {
      // D2: nothing to promote, so the caller must say so rather than leaving
      // the gate looking startable. (This is the only path that leaves
      // `fallback` false, so the runner's unavailable note stays reachable.)
      unavailable.value = true
      fallback.value = false
      return
    }

    unavailable.value = false
    fallback.value = false

    const requestFn = element.requestFullscreen ?? element.webkitRequestFullscreen
    if (typeof requestFn !== 'function') {
      // D2: no element fullscreen (iPhone Safari) — the fixed overlay takes over.
      unavailable.value = true
      fallback.value = true
      active.value = true
      return
    }

    try {
      await requestFn.call(element)
      active.value = true
    } catch {
      unavailable.value = true
      fallback.value = true
      active.value = true
    }
  }

  async function exit(): Promise<void> {
    const doc = document as FullscreenDocument
    const exitFn = document.exitFullscreen ?? doc.webkitExitFullscreen
    if (typeof exitFn === 'function') {
      try {
        await exitFn.call(document)
      } catch {
        /* ignore: the browser may already have left fullscreen */
      }
    }
    active.value = false
    fallback.value = false
  }

  function sync(): void {
    const doc = document as FullscreenDocument
    active.value = Boolean(document.fullscreenElement ?? doc.webkitFullscreenElement)
  }

  onMounted(() => document.addEventListener('fullscreenchange', sync))
  onUnmounted(() => {
    document.removeEventListener('fullscreenchange', sync)
  })

  return { unavailable, active, fallback, request, exit }
}
