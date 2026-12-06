// Framework-free pure logic for the sensors module.
// No Vue imports and no imports from src/core.

const RAD_TO_DEG = 180 / Math.PI

export type Vec3 = { x: number; y: number; z: number }

export type Tilt = { pitch: number; roll: number }

export function lowPassFilter(previous: number | null, sample: number, alpha: number): number {
  if (previous === null) {
    return sample
  }
  const a = Math.min(1, Math.max(0, alpha))
  return previous + a * (sample - previous)
}

export function lowPassVector(previous: Vec3 | null, sample: Vec3, alpha: number): Vec3 {
  if (previous === null) {
    return { x: sample.x, y: sample.y, z: sample.z }
  }
  const a = Math.min(1, Math.max(0, alpha))
  return {
    x: previous.x + a * (sample.x - previous.x),
    y: previous.y + a * (sample.y - previous.y),
    z: previous.z + a * (sample.z - previous.z),
  }
}

// Tilt is derived from accelerationIncludingGravity (the gravity vector), not
// from linear acceleration, because gravity provides the reference "down".
export function tiltFromAcceleration(acc: Vec3): Tilt {
  const { x, y, z } = acc
  const roll = Math.atan2(y, z) * RAD_TO_DEG
  const pitch = Math.atan2(-x, Math.hypot(y, z)) * RAD_TO_DEG
  return {
    pitch,
    roll,
  }
}

export function estimateSampleRate(timestampsMs: readonly number[]): number | null {
  if (timestampsMs.length < 2) {
    return null
  }
  const deltas: number[] = []
  for (let i = 1; i < timestampsMs.length; i += 1) {
    const prev = timestampsMs[i - 1]
    const cur = timestampsMs[i]
    if (prev === undefined || cur === undefined) {
      continue
    }
    const dt = cur - prev
    if (dt > 0) {
      deltas.push(dt)
    }
  }
  if (deltas.length === 0) {
    return null
  }
  const sorted = [...deltas].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  let median: number
  if (sorted.length % 2 === 1) {
    const value = sorted[mid]
    if (value === undefined) return null
    median = value
  } else {
    const left = sorted[mid - 1]
    const right = sorted[mid]
    if (left === undefined || right === undefined) return null
    median = (left + right) / 2
  }
  if (median <= 0) {
    return null
  }
  return 1000 / median
}

export type SensorKey =
  | 'deviceOrientation'
  | 'deviceMotion'
  | 'accelerometer'
  | 'gyroscope'
  | 'magnetometer'
  | 'ambientLight'

export type SensorStatus = 'unknown' | 'api-missing' | 'no-data' | 'active' | 'denied' | 'error'

export type SensorEntry = {
  status: SensorStatus
  apiPresent: boolean
  lastReadingMs: number | null
  pendingSinceMs: number | null
}

export type AvailabilityState = {
  windowMs: number
  sensors: Record<SensorKey, SensorEntry>
}

export type AvailabilityAction =
  | { type: 'reset' }
  | { type: 'api'; sensor: SensorKey; present: boolean }
  | { type: 'reading'; sensor: SensorKey; timestampMs: number; hasValue: boolean }
  | { type: 'error'; sensor: SensorKey; errorName: string }
  | { type: 'tick'; nowMs: number }

const SENSOR_KEYS: SensorKey[] = [
  'deviceOrientation',
  'deviceMotion',
  'accelerometer',
  'gyroscope',
  'magnetometer',
  'ambientLight',
]

function makeEntry(): SensorEntry {
  return { status: 'unknown', apiPresent: false, lastReadingMs: null, pendingSinceMs: null }
}

export function initialAvailabilityState(windowMs = 1000): AvailabilityState {
  const sensors: Record<SensorKey, SensorEntry> = {
    deviceOrientation: makeEntry(),
    deviceMotion: makeEntry(),
    accelerometer: makeEntry(),
    gyroscope: makeEntry(),
    magnetometer: makeEntry(),
    ambientLight: makeEntry(),
  }
  return { windowMs, sensors }
}

function mapErrorToStatus(errorName: string): SensorStatus {
  if (errorName === 'NotAllowedError' || errorName === 'SecurityError') {
    return 'denied'
  }
  return 'error'
}

export function availabilityReducer(
  state: AvailabilityState,
  action: AvailabilityAction,
): AvailabilityState {
  switch (action.type) {
    case 'reset':
      return initialAvailabilityState(state.windowMs)
    case 'api': {
      const sensors = { ...state.sensors }
      sensors[action.sensor] = {
        status: action.present ? 'unknown' : 'api-missing',
        apiPresent: action.present,
        lastReadingMs: null,
        pendingSinceMs: null,
      }
      return { ...state, sensors }
    }
    case 'reading': {
      const entry = state.sensors[action.sensor]
      if (!entry.apiPresent) {
        return state
      }
      const sensors = { ...state.sensors }
      if (action.hasValue) {
        sensors[action.sensor] = {
          ...entry,
          status: 'active',
          lastReadingMs: action.timestampMs,
          pendingSinceMs: null,
        }
      }
      return { ...state, sensors }
    }
    case 'error': {
      const entry = state.sensors[action.sensor]
      const sensors = { ...state.sensors }
      sensors[action.sensor] = {
        ...entry,
        status: mapErrorToStatus(action.errorName),
      }
      return { ...state, sensors }
    }
    case 'tick': {
      const sensors = { ...state.sensors }
      for (const key of SENSOR_KEYS) {
        const entry = sensors[key]
        if (!entry.apiPresent) {
          continue
        }
        if (entry.status === 'unknown') {
          const since = entry.pendingSinceMs ?? action.nowMs
          if (action.nowMs - since >= state.windowMs) {
            sensors[key] = { ...entry, status: 'no-data', pendingSinceMs: since }
          } else {
            sensors[key] = { ...entry, pendingSinceMs: since }
          }
        } else if (entry.status === 'active' && entry.lastReadingMs !== null) {
          if (action.nowMs - entry.lastReadingMs >= state.windowMs) {
            sensors[key] = { ...entry, status: 'no-data' }
          }
        }
      }
      return { ...state, sensors }
    }
    default: {
      const _exhaustive: never = action
      return _exhaustive
    }
  }
}

export function reduceSensorList(
  entries: ReadonlyArray<readonly [SensorKey, boolean]>,
  windowMs = 1000,
): AvailabilityState {
  let state = initialAvailabilityState(windowMs)
  for (const [sensor, present] of entries) {
    state = availabilityReducer(state, { type: 'api', sensor, present })
  }
  return state
}

export type SensorSummary = 'some-active' | 'none-detected' | 'pending'

export function sensorSummary(state: AvailabilityState): SensorSummary {
  if (SENSOR_KEYS.some((key) => state.sensors[key].status === 'active')) {
    return 'some-active'
  }
  if (SENSOR_KEYS.some((key) => state.sensors[key].status === 'unknown')) {
    return 'pending'
  }
  return 'none-detected'
}

/* ------------------------------------------------------------------ *
 * Wave 3 additions: live-visual helpers (pure, unit-testable).
 * ------------------------------------------------------------------ */

/** Expected gravitational magnitude in m/s^2. */
export const GRAVITY_NOMINAL = 9.80665

/** A gravity reading is "in spec" inside this band (m/s^2). */
export const GRAVITY_MIN = 9.3
export const GRAVITY_MAX = 10.3

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

/** Magnitude of a gravity/acceleration vector. */
export function vectorMagnitude(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z)
}

export function isGravityInSpec(magnitude: number): boolean {
  return Number.isFinite(magnitude) && magnitude >= GRAVITY_MIN && magnitude <= GRAVITY_MAX
}

/**
 * Bubble position in a circular spirit level, normalised to [-1, 1] on both
 * axes. Positive x is "right", positive y is "down" (screen convention).
 * `gravity` is the accelerationIncludingGravity vector in device space.
 */
export function bubbleOffset(gravity: Vec3): { x: number; y: number } {
  const mag = vectorMagnitude(gravity)
  if (mag <= 0) return { x: 0, y: 0 }
  return {
    x: clamp(gravity.x / GRAVITY_NOMINAL, -1, 1),
    y: clamp(-gravity.y / GRAVITY_NOMINAL, -1, 1),
  }
}

/** CSS transform for the CSS-3D phone. Alpha/beta/gamma are degrees. */
export function deviceTransform(alpha: number, beta: number, gamma: number): string {
  const a = Number.isFinite(alpha) ? alpha : 0
  const b = Number.isFinite(beta) ? beta : 0
  const g = Number.isFinite(gamma) ? gamma : 0
  return `rotateX(${b.toFixed(2)}deg) rotateY(${g.toFixed(2)}deg) rotateZ(${(-a).toFixed(2)}deg)`
}

export type ChartPoint = { t: number; value: number }

/** Keep only samples newer than `nowMs - windowMs` (inclusive). */
export function windowPoints(
  points: readonly ChartPoint[],
  nowMs: number,
  windowMs: number,
): ChartPoint[] {
  const cutoff = nowMs - windowMs
  return points.filter((p) => p.t >= cutoff)
}

/**
 * Map a value series into SVG polyline points for a chart `width` x `height`
 * covering the last `windowMs`. Older samples sit on the left, newest on the
 * right. Returns an empty string when there is nothing to draw.
 */
export function chartPolyline(
  points: readonly ChartPoint[],
  nowMs: number,
  windowMs: number,
  width: number,
  height: number,
  min: number,
  max: number,
): string {
  if (points.length === 0 || width <= 0 || height <= 0) return ''
  const span = max - min || 1
  const start = nowMs - windowMs
  const parts: string[] = []
  for (const p of points) {
    const x = ((p.t - start) / windowMs) * width
    const norm = (p.value - min) / span
    const y = height - clamp(norm, 0, 1) * height
    parts.push(`${x.toFixed(1)},${y.toFixed(1)}`)
  }
  return parts.join(' ')
}

/** Tone for a metric given the motion-sensor evidence. */
export function motionTone(ok: boolean): 'success' | 'danger' {
  return ok ? 'success' : 'danger'
}

/** Human label key for a sensor status (i18n key, not translated here). */
export function sensorStatusKey(status: SensorStatus): string {
  switch (status) {
    case 'active':
      return 'tests.sensors.statusActive'
    case 'api-missing':
      return 'tests.sensors.statusApiMissing'
    case 'no-data':
      return 'tests.sensors.statusNoData'
    case 'denied':
      return 'tests.sensors.statusDenied'
    case 'error':
      return 'tests.sensors.statusError'
    default:
      return 'tests.sensors.statusPending'
  }
}

/** N1: the status a sensor should *display*.
 *
 *  A sensor that timed out without ever producing a reading has not been
 *  answered — nobody has been asked anything yet — so it reads as "not
 *  requested" (neutral) rather than "no data" (amber). Only a sensor that did
 *  produce readings and then went quiet is genuinely "no data".
 */
export function sensorDisplayStatus(entry: SensorEntry, permissionAsked = false): SensorStatus {
  if (entry.status === 'no-data' && entry.lastReadingMs === null) {
    return 'unknown'
  }
  // N1: a denial or an error only means something once the user has actually
  // been asked. Chromium's generic Accelerometer/Gyroscope constructors throw
  // NotAllowedError on page load without any prompt, so reporting that as a red
  // "Denied" would claim a denial that never happened.
  if (!permissionAsked && (entry.status === 'denied' || entry.status === 'error')) {
    return 'unknown'
  }
  return entry.status
}

/** KitBadge tone for a sensor status.
 *
 *  N1: `unknown` means the user has not been asked yet, so it is neutral — the
 *  amber "no data" and red "denied" colours are reserved for a real answer.
 */
export function sensorBadgeTone(
  status: SensorStatus,
): 'success' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'active':
      return 'success'
    case 'no-data':
      return 'warning'
    case 'denied':
    case 'error':
      return 'danger'
    default:
      return 'neutral'
  }
}

/** N2: the one vocabulary for "has this sensor answered yet". Both the
 *  availability badges and the Readings rows go through this. */
export function sensorStateKey(status: SensorStatus): string {
  switch (status) {
    case 'active':
      return 'tests.sensors.stateActive'
    case 'denied':
      return 'tests.sensors.stateDenied'
    case 'error':
      return 'tests.sensors.stateError'
    case 'api-missing':
      return 'tests.sensors.stateUnavailable'
    case 'no-data':
      return 'tests.sensors.stateNoData'
    default:
      return 'tests.sensors.statePending'
  }
}

/* ------------------------------------------------------------------ *
 * M2-MOTION: phone-first motion play (pure, unit-testable).
 * ------------------------------------------------------------------ */

/**
 * How far the phone must be tilted (degrees) to move the ball to the edge of
 * the tray. A gentle wrist tilt is ~10-20°, so 30° reaches the wall.
 */
export const TILT_RANGE_DEG = 30

/** Ball position in the tray, normalised to [-1, 1] on both axes. */
export type Point = { x: number; y: number }

/**
 * Map a deviceorientation beta/gamma pair to a ball position in the tray.
 *
 * `gamma` is the left-right tilt and `beta` the front-back tilt, so gamma
 * drives x and beta drives y. Positive y is "down the screen" (screen
 * convention), which is the direction a ball rolls when the top edge is
 * lifted.
 */
export function tiltToPosition(beta: number, gamma: number): Point {
  return {
    x: clamp(gamma / TILT_RANGE_DEG, -1, 1),
    y: clamp(beta / TILT_RANGE_DEG, -1, 1),
  }
}

/** Low-pass a tray position toward a new sample. */
export function smoothPoint(previous: Point | null, sample: Point, alpha: number): Point {
  if (previous === null) return sample
  const a = Math.min(1, Math.max(0, alpha))
  return {
    x: previous.x + a * (sample.x - previous.x),
    y: previous.y + a * (sample.y - previous.y),
  }
}

export type Target = Point & { key: string }

/** The five targets: four corners and the centre. */
export const TRAY_TARGETS: readonly Target[] = [
  { key: 'top-left', x: -0.75, y: -0.75 },
  { key: 'top-right', x: 0.75, y: -0.75 },
  { key: 'bottom-left', x: -0.75, y: 0.75 },
  { key: 'bottom-right', x: 0.75, y: 0.75 },
  { key: 'centre', x: 0, y: 0 },
]

/** How close (normalised units) the ball must be to count as reaching a target. */
export const TARGET_RADIUS = 0.22

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function hitTarget(position: Point, target: Target, radius = TARGET_RADIUS): boolean {
  return distance(position, target) <= radius
}

export type TrayState = {
  position: Point
  hit: readonly boolean[]
  /** True once the ball has left the centre, so the centre target is earned. */
  leftCentre: boolean
}

export function initialTrayState(): TrayState {
  return { position: { x: 0, y: 0 }, hit: TRAY_TARGETS.map(() => false), leftCentre: false }
}

/**
 * Feed one smoothed position into the tray. A target that has been reached
 * stays reached, so the player does not lose progress by moving away.
 *
 * The ball starts on the centre target, so the centre only counts once the ball
 * has left it and come back — otherwise that target would light for free and
 * "all five" would only mean the four corners.
 */
export function trayReducer(state: TrayState, position: Point): TrayState {
  const centre = TRAY_TARGETS[4]!
  const leftCentre = state.leftCentre || !hitTarget(position, centre)
  let changed = !leftCentre && state.leftCentre
  const hit = TRAY_TARGETS.map((target, i) => {
    const was = state.hit[i] ?? false
    if (was) return true
    if (i === 4 && !leftCentre) return false
    if (hitTarget(position, target)) {
      changed = true
      return true
    }
    return false
  })
  const moved = state.position.x !== position.x || state.position.y !== position.y
  if (!changed && !moved) return state
  return { position, hit, leftCentre }
}

export function targetsHit(state: TrayState): number {
  return state.hit.filter(Boolean).length
}

export function allTargetsHit(state: TrayState): boolean {
  return TRAY_TARGETS.every((_, i) => state.hit[i] === true)
}

/** One full turn of the phone, flat on the table, proves the gyroscope. */
export const SPIN_TARGET_DEG = 360

/** Accumulate absolute rotation (degrees) from a rotationRate.alpha sample. */
export function accumulateSpin(
  accumulatedDeg: number,
  alphaRateDegPerSec: number,
  dtMs: number,
): number {
  return accumulatedDeg + Math.abs(alphaRateDegPerSec) * (dtMs / 1000)
}

export function spinProgress(accumulatedDeg: number): number {
  return clamp(accumulatedDeg / SPIN_TARGET_DEG, 0, 1)
}

export function spinDone(accumulatedDeg: number): boolean {
  return accumulatedDeg >= SPIN_TARGET_DEG
}

/** Wrap any degree value into [0, 360). */
export function normaliseHeading(deg: number): number {
  if (!Number.isFinite(deg)) return 0
  return ((deg % 360) + 360) % 360
}

/**
 * `deviceorientation.alpha` grows counter-clockwise from north, so a compass
 * heading (clockwise from north) is its complement.
 */
export function headingFromAlpha(alpha: number): number {
  return normaliseHeading(360 - alpha)
}

/** iOS `webkitCompassHeading` is already a clockwise heading from north. */
export function headingFromWebkit(webkitCompassHeading: number): number {
  return normaliseHeading(webkitCompassHeading)
}

/** Smallest absolute difference between two headings, in degrees (0..180). */
export function headingDelta(a: number, b: number): number {
  const d = Math.abs(normaliseHeading(a) - normaliseHeading(b))
  return d > 180 ? 360 - d : d
}

/**
 * A tester turning around must see the heading move by at least `minDelta`.
 * Compares every sample with the first, so a slow drift still counts.
 */
export function headingMoved(samples: readonly number[], minDelta = 15): boolean {
  const first = samples[0]
  if (first === undefined) return false
  return samples.some((s) => headingDelta(first, s) >= minDelta)
}

/** Did the screen orientation change between two readings? */
export function screenOrientationChanged(previous: string, next: string): boolean {
  return previous !== '' && next !== '' && previous !== next
}

export type MotionRuleInput = {
  tiltAvailable: boolean
  spinAvailable: boolean
  allTargets: boolean
  spinComplete: boolean
}

/**
 * The pass rule: prove what the device can prove. A phone with only an
 * accelerometer still passes on the tilt game; one with only a gyroscope still
 * passes on the spin. A device with neither has nothing to prove.
 */
export function motionPassRule(input: MotionRuleInput): boolean {
  const { tiltAvailable, spinAvailable, allTargets, spinComplete } = input
  if (!tiltAvailable && !spinAvailable) return false
  if (tiltAvailable && !allTargets) return false
  if (spinAvailable && !spinComplete) return false
  return true
}
