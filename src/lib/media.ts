import { onMounted, onUnmounted, ref } from 'vue'

export type MediaErrorKind =
  | 'denied'
  | 'not-found'
  | 'in-use'
  | 'overconstrained'
  | 'insecure-context'
  | 'unsupported'
  | 'unknown'

export function mapMediaError(err: unknown): MediaErrorKind {
  const name =
    err &&
    typeof err === 'object' &&
    'name' in err &&
    typeof (err as { name: unknown }).name === 'string'
      ? (err as { name: string }).name
      : ''
  switch (name) {
    case 'NotAllowedError':
      return 'denied'
    case 'NotFoundError':
      return 'not-found'
    case 'NotReadableError':
    case 'AbortError':
      return 'in-use'
    case 'OverconstrainedError':
      return 'overconstrained'
    case 'SecurityError':
      return 'insecure-context'
    default:
      return 'unknown'
  }
}

export async function requestMediaStream(
  constraints: MediaStreamConstraints,
): Promise<{ stream: MediaStream | null; error: MediaErrorKind | null }> {
  if (!navigator.mediaDevices?.getUserMedia) {
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      return { stream: null, error: 'insecure-context' }
    }
    return { stream: null, error: 'unsupported' }
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints)
    return { stream, error: null }
  } catch (err) {
    return { stream: null, error: mapMediaError(err) }
  }
}

export function refreshInBackground(run: () => Promise<void>): void {
  run().catch((err: unknown) => {
    console.debug('media: background refresh failed', err)
  })
}

export function useDevices(kind: MediaDeviceKind) {
  const devices = ref<MediaDeviceInfo[]>([])

  async function refresh(): Promise<void> {
    if (!navigator.mediaDevices?.enumerateDevices) {
      devices.value = []
      return
    }
    // W5 review #14: enumerateDevices() can reject (a devicechange listener must
    // never leave an unhandled rejection), and a stale list is worse than none.
    try {
      const all = await navigator.mediaDevices.enumerateDevices()
      devices.value = all.filter((d) => d.kind === kind)
    } catch (err) {
      devices.value = []
      console.debug('media: enumerateDevices failed', err)
    }
  }

  onMounted(() => {
    refreshInBackground(refresh)
    navigator.mediaDevices?.addEventListener('devicechange', refresh)
  })

  onUnmounted(() => {
    navigator.mediaDevices?.removeEventListener('devicechange', refresh)
  })

  return { devices, refresh }
}

export function useMediaStream() {
  const stream = ref<MediaStream | null>(null)
  // A monotonically increasing request id. Two quick lens switches start two
  // getUserMedia calls; only the newest may assign its stream, and any stream
  // that resolves after a newer request is stopped immediately so the camera
  // light does not stay on.
  let requestId = 0

  function stop(): void {
    requestId += 1
    stream.value?.getTracks().forEach((t) => t.stop())
    stream.value = null
  }

  async function start(
    constraints: MediaStreamConstraints,
  ): Promise<{ stream: MediaStream | null; error: MediaErrorKind | null }> {
    stop()
    const thisRequest = requestId
    const result = await requestMediaStream(constraints)
    // A newer start()/stop() happened while this request was in flight: drop
    // this stream (stopping it) and do not clobber the newer state.
    if (thisRequest !== requestId) {
      result.stream?.getTracks().forEach((t) => t.stop())
      return { stream: null, error: result.error }
    }
    stream.value = result.stream
    return result
  }

  onUnmounted(stop)

  return { stream, start, stop }
}
