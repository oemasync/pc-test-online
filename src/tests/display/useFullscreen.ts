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
export function useFullscreen(
    target: Ref<HTMLElement | null> | (() => HTMLElement | null),
) {
    const unavailable = ref(false)
    const active = ref(false)

    function resolveTarget(): HTMLElement | null {
        return typeof target === 'function' ? target() : target.value
    }

    async function request(): Promise<void> {
        const element = resolveTarget() as FullscreenElement | null
        if (!element) {
            return
        }

        unavailable.value = false

        const doc = document as FullscreenDocument
        const requestFn = element.requestFullscreen ?? element.webkitRequestFullscreen
        if (typeof requestFn !== 'function') {
            unavailable.value = true
            return
        }

        try {
            await requestFn.call(element)
            active.value = true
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