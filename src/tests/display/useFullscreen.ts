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
      return
    }

    unavailable.value = false

    const requestFn = element.requestFullscreen ?? element.webkitRequestFullscreen
    if (typeof requestFn !== 'function') {
      // No element fullscreen (iPhone Safari). The caller decides what that
      // means: a touch profile covers the viewport, a desktop reports it.
      unavailable.value = true
      return
    }

    try {
      await requestFn.call(element)
      // "The promise resolved" is not "the document is fullscreen": a stub, a
      // refused request or a browser that silently ignores it all resolve
      // without entering fullscreen. Reporting active here would raise the
      // fixed full-viewport stage over the page and hide the tab strip.
      // Equally, a resolve without fullscreen must read as unavailable: the
      // runner's desktop note and the touch overlay both key off this flag,
      // and leaving it false made a desktop refusal silent (no stage, no note).
      const doc = document as FullscreenDocument
      active.value = Boolean(document.fullscreenElement ?? doc.webkitFullscreenElement)
      if (!active.value) unavailable.value = true
    } catch {
      unavailable.value = true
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
  }

  function sync(): void {
    const doc = document as FullscreenDocument
    active.value = Boolean(document.fullscreenElement ?? doc.webkitFullscreenElement)
  }

  onMounted(() => document.addEventListener('fullscreenchange', sync))
  onUnmounted(() => {
    document.removeEventListener('fullscreenchange', sync)
  })

  return { unavailable, active, request, exit }
}
