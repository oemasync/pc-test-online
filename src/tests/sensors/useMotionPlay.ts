import { computed, onUnmounted, ref } from 'vue'
import {
  accumulateSpin,
  allTargetsHit,
  headingFromAlpha,
  headingFromWebkit,
  initialTrayState,
  motionPassRule,
  screenOrientationChanged,
  smoothPoint,
  spinDone,
  spinProgress,
  targetsHit,
  tiltToPosition,
  trayReducer,
} from './logic'
import type { Point } from './logic'

/** Smoothing factor for the ball: low enough to read, high enough to follow. */
const BALL_SMOOTHING = 0.35

/** iOS 13+ exposes requestPermission on the event constructors. */
interface PermissionCapable {
  requestPermission?: () => Promise<'granted' | 'denied' | 'default'>
}

type PermissionState = 'not-required' | 'granted' | 'denied'

/**
 * M2-MOTION: the phone motion play.
 *
 * One composable owns the whole flow: the iOS permission ask (which must be
 * made from a tap), the tilt tray, the gyroscope spin and the compass. Every
 * reading is optional — a device that only has an accelerometer still plays.
 */
export function useMotionPlay() {
  /* ---------- permission ---------- */
  const needsPermission = ref(false)
  const permission = ref<PermissionState>('not-required')
  const permissionError = ref<string | null>(null)
  const started = ref(false)

  /* ---------- tilt tray ---------- */
  const tray = ref(initialTrayState())
  const tiltAvailable = ref(false)

  /* ---------- gyroscope spin ---------- */
  const spinDeg = ref(0)
  const spinAvailable = ref(false)
  let lastMotionMs: number | null = null
  let attached = false

  /* ---------- compass ---------- */
  const heading = ref<number | null>(null)
  const compassAvailable = ref(false)
  const headingSamples: number[] = []

  /* ---------- magnetometer / ambient light (readouts only) ---------- */
  const magnetometer = ref<number | null>(null)
  const ambientLux = ref<number | null>(null)

  /* ---------- screen orientation ---------- */
  const screenType = ref('')
  const screenAngle = ref<number | null>(null)
  const orientationStart = ref('')
  const orientationChanged = ref(false)
  const orientationLockable = ref(false)

  /* ---------- generic sensors ---------- */
  interface SensorLike {
    start(): void
    stop(): void
    addEventListener(type: string, cb: (e: Event) => void): void
    removeEventListener(type: string, cb: (e: Event) => void): void
    x?: number | null
    y?: number | null
    z?: number | null
    illuminance?: number | null
  }
  const generic: SensorLike[] = []
  const genericHandlers: Array<{ sensor: SensorLike; type: string; fn: (e: Event) => void }> = []

  const targetsLit = computed(() => targetsHit(tray.value))
  const tiltDone = computed(() => allTargetsHit(tray.value))
  const spinFraction = computed(() => spinProgress(spinDeg.value))
  const spinComplete = computed(() => spinDone(spinDeg.value))
  const compassMoved = computed(() => headingSamples.length > 1)

  /** The pass rule: prove what the device can prove. */
  const canPass = computed(() =>
    motionPassRule({
      tiltAvailable: tiltAvailable.value,
      spinAvailable: spinAvailable.value,
      allTargets: tiltDone.value,
      spinComplete: spinComplete.value,
    }),
  )

  /** The one line that tells the tester what to do next. */
  const promptKey = computed(() => {
    if (permission.value === 'denied') return 'tests.sensors.deniedTitle'
    if (!started.value) return 'tests.sensors.startPrompt'
    if (tiltAvailable.value && !tiltDone.value) return 'tests.sensors.tiltPrompt'
    if (spinAvailable.value && !spinComplete.value) return 'tests.sensors.spinPrompt'
    if (canPass.value) return 'tests.sensors.donePrompt'
    return 'tests.sensors.startPrompt'
  })

  function permissionFn(name: string): (() => Promise<string>) | undefined {
    const ctor = (globalThis as Record<string, unknown>)[name] as PermissionCapable | undefined
    return typeof ctor?.requestPermission === 'function'
      ? () => ctor.requestPermission!()
      : undefined
  }

  function genericCtor(
    name: string,
  ): (new (opts?: { frequency?: number }) => SensorLike) | undefined {
    const ctor = (globalThis as Record<string, unknown>)[name]
    return typeof ctor === 'function'
      ? (ctor as new (opts?: { frequency?: number }) => SensorLike)
      : undefined
  }

  /* ---------- event handlers ---------- */
  function onOrientation(event: DeviceOrientationEvent): void {
    const raw = event as unknown as {
      alpha?: number | null
      beta?: number | null
      gamma?: number | null
      webkitCompassHeading?: number | null
    }
    const beta = raw.beta
    const gamma = raw.gamma
    if (typeof beta === 'number' && typeof gamma === 'number') {
      tiltAvailable.value = true
      const sample: Point = tiltToPosition(beta, gamma)
      tray.value = trayReducer(tray.value, smoothPoint(tray.value.position, sample, BALL_SMOOTHING))
    }
    // iOS reports a clockwise heading directly; everywhere else alpha is
    // counter-clockwise and has to be complemented.
    if (typeof raw.webkitCompassHeading === 'number') {
      heading.value = headingFromWebkit(raw.webkitCompassHeading)
      compassAvailable.value = true
      pushHeading(heading.value)
    } else if (typeof raw.alpha === 'number') {
      heading.value = headingFromAlpha(raw.alpha)
      compassAvailable.value = true
      pushHeading(heading.value)
    }
  }

  function pushHeading(value: number): void {
    headingSamples.push(value)
    if (headingSamples.length > 120) headingSamples.shift()
  }

  function onMotion(event: DeviceMotionEvent): void {
    const raw = event as unknown as { rotationRate?: { alpha?: number | null } | null }
    const rate = raw.rotationRate?.alpha
    const now = performance.now()
    if (typeof rate === 'number') {
      spinAvailable.value = true
      const dt = lastMotionMs === null ? 0 : now - lastMotionMs
      spinDeg.value = accumulateSpin(spinDeg.value, rate, dt)
    }
    lastMotionMs = now
  }

  function readScreenOrientation(): void {
    const so = (screen as { orientation?: { type?: string; angle?: number } }).orientation
    if (!so) {
      orientationLockable.value = true
      return
    }
    screenType.value = so.type ?? ''
    screenAngle.value = typeof so.angle === 'number' ? so.angle : null
    if (orientationStart.value === '') orientationStart.value = screenType.value
    if (screenOrientationChanged(orientationStart.value, screenType.value)) {
      orientationChanged.value = true
    }
  }

  function startGeneric(): void {
    const map: Array<[string, 'magnetometer' | 'light']> = [
      ['Magnetometer', 'magnetometer'],
      ['AmbientLightSensor', 'light'],
    ]
    for (const [ctorName, kind] of map) {
      const Ctor = genericCtor(ctorName)
      if (!Ctor) continue
      try {
        const sensor = new Ctor({ frequency: 10 })
        const fn = (): void => {
          if (kind === 'magnetometer') magnetometer.value = sensor.x ?? null
          else ambientLux.value = sensor.illuminance ?? null
        }
        sensor.addEventListener('reading', fn)
        genericHandlers.push({ sensor, type: 'reading', fn })
        generic.push(sensor)
        sensor.start()
      } catch (err) {
        // A blocked generic sensor is a missing readout, not a failure: the
        // compass and the play do not depend on it.
        console.debug('sensors: generic sensor unavailable', ctorName, err)
      }
    }
  }

  /** Called from the "Allow motion sensors" tap, as iOS requires. */
  async function requestPermission(): Promise<void> {
    permissionError.value = null
    try {
      const askDO = permissionFn('DeviceOrientationEvent')
      if (askDO) {
        const r = await askDO()
        if (r !== 'granted') {
          permission.value = 'denied'
          return
        }
      }
      const askDM = permissionFn('DeviceMotionEvent')
      if (askDM) {
        const r = await askDM()
        if (r !== 'granted') {
          permission.value = 'denied'
          return
        }
      }
      permission.value = 'granted'
    } catch (err) {
      permission.value = 'denied'
      permissionError.value = err instanceof Error ? err.name : 'Error'
    }
  }

  /**
   * Attach the listeners without asking anything. Safe to call more than once.
   * The readings stay inert until `begin()` on iOS, because the browser will
   * not deliver motion events before the permission tap.
   */
  function attach(): void {
    if (attached) return
    attached = true
    needsPermission.value = permissionFn('DeviceOrientationEvent') !== undefined
    window.addEventListener('deviceorientation', onOrientation as EventListener)
    window.addEventListener('devicemotion', onMotion as EventListener)
    screen.orientation?.addEventListener?.('change', readScreenOrientation)
    readScreenOrientation()
    startGeneric()
  }

  /** Begin the play. Called from the permission tap (or immediately where no
   *  permission is needed). */
  function start(): void {
    attach()
    started.value = true
  }

  onUnmounted(() => {
    window.removeEventListener('deviceorientation', onOrientation as EventListener)
    window.removeEventListener('devicemotion', onMotion as EventListener)
    screen.orientation?.removeEventListener?.('change', readScreenOrientation)
    for (const { sensor, type, fn } of genericHandlers) sensor.removeEventListener(type, fn)
    for (const sensor of generic) sensor.stop()
    generic.length = 0
    genericHandlers.length = 0
  })

  return {
    permission,
    permissionError,
    needsPermission,
    started,
    requestPermission,
    start,
    attach,
    tray,
    tiltAvailable,
    tiltDone,
    targetsLit,
    spinDeg,
    spinAvailable,
    spinFraction,
    spinComplete,
    heading,
    compassAvailable,
    compassMoved,
    magnetometer,
    ambientLux,
    screenType,
    screenAngle,
    orientationChanged,
    orientationLockable,
    canPass,
    promptKey,
  }
}
