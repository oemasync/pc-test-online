import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

/**
 * "Lower your volume" advisory notice. The parent renders it above the stage on
 * the first visit; it never locks playback, and every play control works whether
 * or not it has been dismissed. Dismissing it is remembered in sessionStorage so
 * it stays hidden for the session but never leaks across sessions.
 */
const STORAGE_KEY = 'pc-test-online:speakers:volume-ack'

export function useVolumeNotice() {
  const dismissed = ref(false)

  function read(): void {
    try {
      dismissed.value = sessionStorage.getItem(STORAGE_KEY) === '1'
    } catch {
      dismissed.value = false
    }
  }

  function dismiss(): void {
    dismissed.value = true
    try {
      sessionStorage.setItem(STORAGE_KEY, '1')
    } catch {
      /* storage unavailable: the in-memory dismissal still holds */
    }
  }

  onMounted(read)

  return { dismissed, dismiss }
}

/** Small helper for canvases: keep the backing store crisp on any DPR. */
export function useCanvasSize(canvas: { value: HTMLCanvasElement | null }, cssHeight: number) {
  const dpr = ref(1)
  const width = ref(0)

  function measure(): void {
    const el = canvas.value
    if (!el) return
    const w = el.clientWidth
    width.value = w
    dpr.value = window.devicePixelRatio || 1
    el.width = Math.max(1, Math.round(w * dpr.value))
    el.height = Math.max(1, Math.round(cssHeight * dpr.value))
  }

  let observer: ResizeObserver | null = null
  onMounted(() => {
    measure()
    const el = canvas.value
    if (el && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => measure())
      observer.observe(el)
    }
  })
  onUnmounted(() => {
    observer?.disconnect()
    observer = null
  })

  return { dpr, width, measure }
}

/** Read a CSS custom property from the document root as a plain string. */
export function readToken(name: string): string {
  if (typeof getComputedStyle !== 'function' || typeof document === 'undefined') return ''
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

/**
 * Watch the resolved theme and re-read tokens when it flips. Returns nothing;
 * the callback is invoked on mount and on every `data-theme` change.
 */
export function useThemeTokens(onChange: () => void) {
  let observer: MutationObserver | null = null
  onMounted(() => {
    onChange()
    if (typeof MutationObserver === 'undefined') return
    observer = new MutationObserver(() => onChange())
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })
  })
  onUnmounted(() => {
    observer?.disconnect()
    observer = null
  })
}

/** Format an integer with the current locale, falling back to an em dash. */
export function useIntegerFormat() {
  const { locale } = useI18n()
  const fmt = computed(() => new Intl.NumberFormat(locale.value))
  return (value: number | null | undefined): string =>
    value === null || value === undefined || !Number.isFinite(value) ? '—' : fmt.value.format(value)
}

/** Watch document visibility and expose a `hidden` ref for rAF pausing. */
export function useDocumentHidden() {
  const hidden = ref(typeof document !== 'undefined' ? document.hidden : false)
  const update = (): void => {
    hidden.value = document.hidden
  }
  onMounted(() => document.addEventListener('visibilitychange', update))
  onUnmounted(() => document.removeEventListener('visibilitychange', update))
  return { hidden }
}
