// Framework-free pure logic for the sensors module.
// No Vue imports and no imports from src/core.

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  const clamped = Math.min(max, Math.max(min, value))
  // Avoid -0: a rotated axis can land on it and it stringifies as "0" vs "-0".
  return clamped === 0 ? 0 : clamped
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

export type TiltOffset = { beta: number; gamma: number }

export const ZERO_OFFSET: TiltOffset = { beta: 0, gamma: 0 }

/**
 * Map a deviceorientation beta/gamma pair to a ball position in the tray.
 *
 * `gamma` is the left-right tilt and `beta` the front-back tilt, so gamma
 * drives x and beta drives y. Positive y is "down the screen" (screen
 * convention), which is the direction a ball rolls when the top edge is
 * lifted.
 *
 * `offset` is the angle the phone was held at when the game started, so a
 * natural reading angle does not pin the ball to one wall. `angle` is
 * `screen.orientation.angle`: in landscape the device axes are rotated, so
 * the pair is turned back before it is mapped.
 */
export function tiltToPosition(
  beta: number,
  gamma: number,
  offset: TiltOffset = ZERO_OFFSET,
  angle = 0,
): Point {
  const b = beta - offset.beta
  const g = gamma - offset.gamma
  // Quarter turns only, as a matrix, so no trigonometry creeps in: a rotated
  // axis must read as exactly zero, not 1e-17. The pair is turned by the
  // rotation, which preserves handedness: at 90° the old x becomes -y and the
  // old y becomes x (a reflection would flip the ball's behaviour instead).
  const turns = (((Math.round(angle / 90) * 90) % 360) + 360) % 360
  let y = b
  let x = g
  // The pair is turned by +angle: (x, y) -> (x cos - y sin, x sin + y cos),
  // which at a quarter turn is (x, y) -> (-y, x). A proper rotation keeps
  // handedness; the previous mapping reflected one axis, so a 90-degree
  // turn flipped the ball's behaviour on one axis instead of turning it.
  if (turns === 90) {
    x = -b
    y = g
  } else if (turns === 180) {
    x = -g
    y = -b
  } else if (turns === 270) {
    x = b
    y = -g
  }
  return {
    x: clamp(x / TILT_RANGE_DEG, -1, 1),
    y: clamp(y / TILT_RANGE_DEG, -1, 1),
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
  let changed = false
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

/* ------------------------------------------------------------------ *
 * Gyroscope spin.
 *
 * A real turn is one direction held for a second; a wobble is the rate
 * changing sign. So the SIGNED rate is accumulated and the turn only counts
 * when the net rotation reaches 360°. A dead-band drops the noise floor, the
 * dt cap stops a backgrounded tab from banking a turn in one sample, and the
 * flat check keeps the wrist motion of the tilt game out of the ring.
 * ------------------------------------------------------------------ */

/** One full turn of the phone, flat on the table, proves the gyroscope. */
export const SPIN_TARGET_DEG = 360

/** Below this rate (°/s) the sample is noise, not a turn. */
export const SPIN_DEAD_BAND = 5

/** A single sample may not stand in for more than this long (ms). */
export const SPIN_MAX_DT_MS = 100

/** The phone must be within this of flat for the turn to count (degrees). */
export const SPIN_FLAT_LIMIT_DEG = 20

/** Is the phone flat enough for a spin to count? */
export function isFlat(beta: number, gamma: number, limit = SPIN_FLAT_LIMIT_DEG): boolean {
  return Math.abs(beta) <= limit && Math.abs(gamma) <= limit
}

/**
 * The beta/gamma a gravity vector implies, for browsers whose devicemotion
 * event carries `accelerationIncludingGravity` but no orientation partner.
 * A reading on the z axis is flat; a reading on y is held upright; a reading
 * on x is on its side.
 */
export function gravityTilt(x: number, y: number, z: number): TiltOffset | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null
  if (Math.hypot(x, y, z) === 0) return null
  const toDeg = 180 / Math.PI
  const beta = Math.atan2(y, z) * toDeg
  const gamma = Math.atan2(-x, Math.hypot(y, z)) * toDeg
  return { beta: beta === 0 ? 0 : beta, gamma: gamma === 0 ? 0 : gamma }
}

/**
 * Accumulate signed rotation (degrees) from a rotationRate.alpha sample.
 *
 * The rate is signed, so turning back and forth cancels out instead of adding
 * up. `dtMs` is capped, so one long gap cannot complete the turn.
 */
export function accumulateSpin(
  accumulatedDeg: number,
  alphaRateDegPerSec: number,
  dtMs: number,
): number {
  if (!Number.isFinite(alphaRateDegPerSec) || !Number.isFinite(dtMs)) return accumulatedDeg
  if (Math.abs(alphaRateDegPerSec) < SPIN_DEAD_BAND) return accumulatedDeg
  const dt = Math.min(Math.max(0, dtMs), SPIN_MAX_DT_MS)
  return accumulatedDeg + alphaRateDegPerSec * (dt / 1000)
}

export function spinProgress(accumulatedDeg: number): number {
  return clamp(Math.abs(accumulatedDeg) / SPIN_TARGET_DEG, 0, 1)
}

export function spinDone(accumulatedDeg: number): boolean {
  return Math.abs(accumulatedDeg) >= SPIN_TARGET_DEG
}

/* ------------------------------------------------------------------ *
 * Compass.
 *
 * Chrome Android's `deviceorientation.alpha` is relative to an arbitrary
 * zero, so it cannot be a heading. Absolute sources only:
 * `webkitCompassHeading` (iOS), then `deviceorientationabsolute` (or
 * `event.absolute === true`), then the AbsoluteOrientationSensor. With none
 * of them the compass is hidden.
 * ------------------------------------------------------------------ */

/** Wrap any degree value into [0, 360). */
export function normaliseHeading(deg: number): number {
  if (!Number.isFinite(deg)) return 0
  return ((deg % 360) + 360) % 360
}

/** The source a heading came from, in preference order. */
export type HeadingSource = 'webkit' | 'absolute' | 'sensor' | 'none'

/** iOS `webkitCompassHeading` is already a clockwise heading from north. */
export function headingFromWebkit(webkitCompassHeading: number): number {
  return normaliseHeading(webkitCompassHeading)
}

/** An absolute event is already a clockwise heading from north. */
export function headingFromAbsolute(deg: number): number {
  return normaliseHeading(deg)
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

/* ------------------------------------------------------------------ *
 * Screen rotation step (optional, never blocks the pass).
 * ------------------------------------------------------------------ */

/**
 * Did the tester get from portrait to landscape and back? Both crossings are
 * required, so a single rotation does not tick.
 */
export function rotationStepDone(seen: readonly string[]): boolean {
  const portrait = seen.some((t) => t.startsWith('portrait'))
  const landscape = seen.some((t) => t.startsWith('landscape'))
  if (!portrait || !landscape) return false
  const firstLandscape = seen.findIndex((t) => t.startsWith('landscape'))
  return seen.slice(firstLandscape + 1).some((t) => t.startsWith('portrait'))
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
