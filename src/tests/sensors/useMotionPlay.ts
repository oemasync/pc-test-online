import { computed, onUnmounted, ref } from 'vue'
import {
  accumulateSpin,
  allTargetsHit,
  headingFromAbsolute,
  headingFromWebkit,
  gravityTilt,
  headingMoved,
  initialTrayState,
  isFlat,
  motionPassRule,
  rotationStepDone,
  smoothPoint,
  spinDone,
  spinProgress,
  targetsHit,
  tiltToPosition,
  trayReducer,
} from './logic'
import type { HeadingSource, Point, TiltOffset } from './logic'

/** Smoothing factor for the ball: low enough to read, high enough to follow. */
const BALL_SMOOTHING = 0.35

/** No reading for this long means the device has no motion sensors (ms). */
const NO_SENSOR_WINDOW_MS = 2000

/** The heading must move by this much to tick "compass responds" (degrees). */
const COMPASS_MIN_DELTA = 15

/** iOS 13+ exposes requestPermission on the event constructors. */
interface PermissionCapable {
  requestPermission?: () => Promise<'granted' | 'denied' | 'default'>
}

type PermissionState = 'not-required' | 'granted' | 'denied'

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

/**
 * M2-MOTION: the phone motion play.
 *
 * One composable owns the whole flow: the iOS permission ask (which must be
 * made from a tap), the tilt tray, the gyroscope spin, the compass and the
 * optional rotation step. Every reading is optional — a device that only has
 * an accelerometer still plays, and a device with no sensors at all is told so
 * instead of waiting forever.
 */
export function useMotionPlay() {
  /* ---------- permission ---------- */
  const needsPermission = ref(false)
  const permission = ref<PermissionState>('not-required')
  const permissionError = ref<string | null>(null)
  /** True once a permission ask has resolved (grant or refusal). */
  const permissionAsked = ref(false)
  /** True while a permission ask is in flight (also disables the gate button). */
  const asking = ref(false)
  const started = ref(false)

  /* ---------- tilt tray ---------- */
  const tray = ref(initialTrayState())
  const tiltAvailable = ref(false)
  const offset = ref<TiltOffset>({ beta: 0, gamma: 0 })
  let offsetCaptured = false
  /** The last beta/gamma the orientation stream reported: the flatness truth. */
  let lastOrientation: TiltOffset | null = null
  /** Set on unmount so a late permission answer cannot touch dead state. */
  let disposed = false

  /* ---------- gyroscope spin ---------- */
  const spinDeg = ref(0)
  const spinAvailable = ref(false)
  let lastMotionMs: number | null = null
  let attached = false

  /* ---------- compass ---------- */
  const heading = ref<number | null>(null)
  const compassAvailable = ref(false)
  const headingSource = ref<HeadingSource>('none')
  const compassMoved = ref(false)
  const headingSamples: number[] = []

  /* ---------- no sensors at all ---------- */
  const noSensors = ref(false)
  let sawReading = false
  let noSensorTimer: ReturnType<typeof setTimeout> | null = null

  /* ---------- magnetometer / ambient light (readouts only) ---------- */
  const magnetometer = ref<number | null>(null)
  const ambientLux = ref<number | null>(null)

  /* ---------- screen orientation ---------- */
  const screenType = ref('')
  const screenAngle = ref<number | null>(null)
  const seenTypes: string[] = []
  const rotationDone = ref(false)
  let orientationReading = false

  /* ---------- generic sensors ---------- */
  const generic: SensorLike[] = []
  const genericHandlers: Array<{ sensor: SensorLike; type: string; fn: (e: Event) => void }> = []

  const targetsLit = computed(() => targetsHit(tray.value))
  const tiltDone = computed(() => allTargetsHit(tray.value))
  const spinFraction = computed(() => spinProgress(spinDeg.value))
  const spinComplete = computed(() => spinDone(spinDeg.value))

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
    if (noSensors.value) return 'tests.sensors.noSensors'
    if (!started.value) return 'tests.sensors.startPrompt'
    if (tiltAvailable.value && !tiltDone.value) return 'tests.sensors.tiltPrompt'
    if (spinAvailable.value && !spinComplete.value) return 'tests.sensors.spinPrompt'
    if (canPass.value) return 'tests.sensors.donePrompt'
    return 'tests.sensors.startPrompt'
  })

  /**
   * Does this browser need a tap before motion events flow? Only iOS does, and
   * it says so through the constructor's requestPermission. Chromium on
   * localhost exposes the same method and refuses it, so the user agent decides
   * rather than the mere presence of the API.
   */
  function needsTap(): boolean {
    const ua = navigator.userAgent
    const iOS =
      /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
    return iOS && permissionFn('DeviceOrientationEvent') !== undefined
  }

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

  /**
   * A reading from any source. Ignored until `start()` runs, so nothing counts
   * while the iOS gate is still showing (item 1), and it clears the
   * no-sensors state the moment the device proves it can talk.
   */
  function markReading(): void {
    sawReading = true
    if (noSensors.value) noSensors.value = false
    if (noSensorTimer !== null) {
      clearTimeout(noSensorTimer)
      noSensorTimer = null
    }
  }

  function onOrientation(event: DeviceOrientationEvent): void {
    if (!started.value) return
    const raw = event as unknown as {
      alpha?: number | null
      beta?: number | null
      gamma?: number | null
      absolute?: boolean | null
      webkitCompassHeading?: number | null
    }
    const beta = raw.beta
    const gamma = raw.gamma
    if (typeof beta === 'number' && typeof gamma === 'number') {
      lastOrientation = { beta, gamma }
      markReading()
      // The first tilt after the tap is the angle the phone is held at: zero
      // the tray there so a natural reading angle does not pin the ball.
      if (!offsetCaptured) {
        offset.value = { beta, gamma }
        offsetCaptured = true
      }
      tiltAvailable.value = true
      const sample: Point = tiltToPosition(beta, gamma, offset.value, screenAngle.value ?? 0)
      tray.value = trayReducer(tray.value, smoothPoint(tray.value.position, sample, BALL_SMOOTHING))
    }
    // Absolute sources only: iOS reports a clockwise heading directly, and an
    // absolute event is already clockwise from north. A plain relative alpha
    // is an arbitrary zero on Chrome Android, so it is not a heading.
    if (typeof raw.webkitCompassHeading === 'number') {
      setHeading(headingFromWebkit(raw.webkitCompassHeading), 'webkit')
    } else if (raw.absolute === true && typeof raw.alpha === 'number') {
      setHeading(headingFromAbsolute(raw.alpha), 'absolute')
    }
  }

  /** The AbsoluteOrientationSensor path, where the generic API exists. */
  function onAbsoluteOrientation(event: Event): void {
    if (!started.value) return
    const raw = event as unknown as { alpha?: number | null }
    if (typeof raw.alpha === 'number') setHeading(headingFromAbsolute(raw.alpha), 'sensor')
  }

  function setHeading(value: number, source: HeadingSource): void {
    heading.value = value
    headingSource.value = source
    compassAvailable.value = true
    headingSamples.push(value)
    if (headingSamples.length > 120) headingSamples.shift()
    if (!compassMoved.value && headingMoved(headingSamples, COMPASS_MIN_DELTA)) {
      compassMoved.value = true
    }
  }

  function onMotion(event: DeviceMotionEvent): void {
    if (!started.value) return
    const raw = event as unknown as {
      rotationRate?: { alpha?: number | null } | null
      accelerationIncludingGravity?: {
        x?: number | null
        y?: number | null
        z?: number | null
      } | null
    }
    const rate = raw.rotationRate?.alpha
    const now = performance.now()
    if (typeof rate === 'number') {
      markReading()
      spinAvailable.value = true
      // Only a phone held roughly flat can be spun on the table; the wrist
      // motion of the tilt game must not fill the ring. A devicemotion event
      // carries no beta/gamma, so flatness comes from the orientation stream,
      // falling back to the gravity vector when that stream is silent.
      const tilt =
        lastOrientation ??
        gravityTilt(
          raw.accelerationIncludingGravity?.x ?? Number.NaN,
          raw.accelerationIncludingGravity?.y ?? Number.NaN,
          raw.accelerationIncludingGravity?.z ?? Number.NaN,
        )
      const flat = tilt !== null && isFlat(tilt.beta, tilt.gamma)
      const dt = lastMotionMs === null ? 0 : now - lastMotionMs
      if (flat) spinDeg.value = accumulateSpin(spinDeg.value, rate, dt)
    }
    lastMotionMs = now
  }

  /** A backgrounded tab must not bank a turn on its first sample back. */
  function onVisibility(): void {
    lastMotionMs = null
  }

  function readScreenOrientation(): void {
    const so = (screen as { orientation?: { type?: string; angle?: number } }).orientation
    if (!so) return
    orientationReading = true
    screenType.value = so.type ?? ''
    screenAngle.value = typeof so.angle === 'number' ? so.angle : null
    const type = screenType.value
    if (type !== '' && seenTypes[seenTypes.length - 1] !== type) seenTypes.push(type)
    if (!rotationDone.value && rotationStepDone(seenTypes)) rotationDone.value = true
  }

  function startGeneric(): void {
    const map: Array<[string, 'magnetometer' | 'light' | 'absolute']> = [
      ['Magnetometer', 'magnetometer'],
      ['AmbientLightSensor', 'light'],
      ['AbsoluteOrientationSensor', 'absolute'],
    ]
    for (const [ctorName, kind] of map) {
      const Ctor = genericCtor(ctorName)
      if (!Ctor) continue
      try {
        const sensor = new Ctor({ frequency: 10 })
        const fn = (): void => {
          // Same gate as the event streams: nothing counts before the tap.
          if (!started.value) return
          if (kind === 'magnetometer') magnetometer.value = sensor.x ?? null
          else if (kind === 'light') ambientLux.value = sensor.illuminance ?? null
          else {
            // The sensor's own alpha lives on the instance, not the event.
            const raw = sensor as unknown as { alpha?: number | null }
            if (typeof raw.alpha === 'number') {
              setHeading(headingFromAbsolute(raw.alpha), 'sensor')
            }
          }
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

  function armNoSensorTimer(): void {
    if (noSensorTimer !== null) clearTimeout(noSensorTimer)
    noSensorTimer = setTimeout(() => {
      noSensorTimer = null
      if (!sawReading) noSensors.value = true
    }, NO_SENSOR_WINDOW_MS)
  }

  /**
   * Attach the listeners without asking anything. Safe to call more than once.
   * The readings stay inert until `start()`, because the browser will not
   * deliver motion events before the iOS permission tap.
   */
  function attach(): void {
    if (attached) return
    attached = true
    needsPermission.value = needsTap()
    window.addEventListener('deviceorientation', onOrientation as EventListener)
    window.addEventListener('deviceorientationabsolute', onAbsoluteOrientation as EventListener)
    window.addEventListener('devicemotion', onMotion as EventListener)
    document.addEventListener('visibilitychange', onVisibility)
    if (orientationReading || screen.orientation) {
      screen.orientation?.addEventListener?.('change', readScreenOrientation)
      readScreenOrientation()
    }
    startGeneric()
  }

  /** Reset the play's progress so a tap starts from a clean slate. */
  function resetProgress(): void {
    tray.value = initialTrayState()
    spinDeg.value = 0
    lastMotionMs = null
    offsetCaptured = false
    offset.value = { beta: 0, gamma: 0 }
  }

  /**
   * Begin the play. Called from the permission tap, or immediately where no
   * permission is needed (Android/desktop), so those users are never gated.
   */
  function start(): void {
    attach()
    resetProgress()
    started.value = true
    armNoSensorTimer()
  }

  /**
   * Zero the tray at the angle the phone is held at now. Targets already
   * reached stay reached: recentring re-zeros the ball, it does not un-earn
   * progress the player has made.
   */
  function recentre(): void {
    offsetCaptured = false
    // The ball is left where it is; the next reading re-zeros it at the
    // angle the phone is held at now.
  }

  /**
   * Ask both permissions from the one tap. Awaiting them one after the other
   * can outlive the user activation on iOS and report a false "denied".
   */
  async function requestPermission(): Promise<void> {
    // One ask per tap: a second tap while the first is in flight must not
    // re-fire it or move the play on early.
    if (asking.value) return
    asking.value = true
    permissionError.value = null
    const asks = [permissionFn('DeviceOrientationEvent'), permissionFn('DeviceMotionEvent')].filter(
      (fn): fn is () => Promise<string> => fn !== undefined,
    )
    if (asks.length === 0) {
      permission.value = 'granted'
      permissionAsked.value = true
      return
    }
    try {
      const results = await Promise.all(asks.map((ask) => ask()))
      if (disposed) return
      permission.value = results.every((r) => r === 'granted') ? 'granted' : 'denied'
      permissionAsked.value = true
    } catch (err) {
      if (disposed) return
      permission.value = 'denied'
      permissionAsked.value = true
      permissionError.value = err instanceof Error ? err.name : 'Error'
    } finally {
      asking.value = false
    }
  }

  onUnmounted(() => {
    disposed = true
    window.removeEventListener('deviceorientation', onOrientation as EventListener)
    window.removeEventListener('deviceorientationabsolute', onAbsoluteOrientation as EventListener)
    window.removeEventListener('devicemotion', onMotion as EventListener)
    document.removeEventListener('visibilitychange', onVisibility)
    screen.orientation?.removeEventListener?.('change', readScreenOrientation)
    if (noSensorTimer !== null) clearTimeout(noSensorTimer)
    for (const { sensor, type, fn } of genericHandlers) sensor.removeEventListener(type, fn)
    for (const sensor of generic) sensor.stop()
    generic.length = 0
    genericHandlers.length = 0
  })

  return {
    permission,
    permissionAsked,
    permissionError,
    asking,
    needsPermission,
    started,
    requestPermission,
    start,
    attach,
    recentre,
    tray,
    tiltAvailable,
    tiltDone,
    targetsLit,
    spinDeg,
    spinAvailable,
    spinFraction,
    spinComplete,
    heading,
    headingSource,
    compassAvailable,
    compassMoved,
    noSensors,
    magnetometer,
    ambientLux,
    screenType,
    screenAngle,
    rotationDone,
    canPass,
    promptKey,
  }
}
