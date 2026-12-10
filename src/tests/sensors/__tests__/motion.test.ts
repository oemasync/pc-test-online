import { describe, it, expect } from 'vitest'
import {
  TILT_RANGE_DEG,
  tiltToPosition,
  smoothPoint,
  TRAY_TARGETS,
  TARGET_RADIUS,
  distance,
  hitTarget,
  initialTrayState,
  trayReducer,
  targetsHit,
  allTargetsHit,
  SPIN_TARGET_DEG,
  SPIN_DEAD_BAND,
  SPIN_MAX_DT_MS,
  isFlat,
  gravityTilt,
  accumulateSpin,
  spinProgress,
  spinDone,
  normaliseHeading,
  headingFromAbsolute,
  headingFromWebkit,
  headingDelta,
  headingMoved,
  rotationStepDone,
  motionPassRule,
} from '../logic'

describe('tiltToPosition', () => {
  it('centres the ball on a level phone', () => {
    expect(tiltToPosition(0, 0)).toEqual({ x: 0, y: 0 })
  })

  it('moves right when gamma is positive', () => {
    expect(tiltToPosition(0, TILT_RANGE_DEG).x).toBe(1)
  })

  it('moves down when beta is positive', () => {
    expect(tiltToPosition(TILT_RANGE_DEG, 0).y).toBe(1)
  })

  it('clamps past the tray wall', () => {
    const p = tiltToPosition(180, -180)
    expect(p.x).toBe(-1)
    expect(p.y).toBe(1)
  })

  it('is proportional inside the range', () => {
    expect(tiltToPosition(0, TILT_RANGE_DEG / 2).x).toBeCloseTo(0.5, 5)
  })

  // Item 13: the angle the phone is held at when the game starts is zero.
  it('subtracts the starting angle so a held tilt reads as centred', () => {
    const p = tiltToPosition(24, 18, { beta: 24, gamma: 18 })
    expect(p).toEqual({ x: 0, y: 0 })
  })

  it('measures the tilt relative to the captured offset', () => {
    const p = tiltToPosition(24, TILT_RANGE_DEG + 18, { beta: 24, gamma: 18 })
    expect(p.x).toBe(1)
    expect(p.y).toBe(0)
  })

  // Item 13: in landscape the device axes are rotated, so the pair turns back.
  // The mapping must stay a proper rotation: turning the phone a quarter turn
  // moves a tilt drawn one way to the same tilt drawn the other way. Asymmetric
  // inputs are used on purpose: with equal beta and gamma a reflection and a
  // rotation agree, so only an asymmetric pair can tell them apart.
  it('rotates the axes for a 90 degree turn without reflecting them', () => {
    const p = tiltToPosition(TILT_RANGE_DEG, 0, { beta: 0, gamma: 0 }, 90)
    expect(p.x).toBeCloseTo(-1, 5)
    expect(p.y).toBeCloseTo(0, 5)
    const q = tiltToPosition(0, TILT_RANGE_DEG, { beta: 0, gamma: 0 }, 90)
    expect(q.x).toBeCloseTo(0, 5)
    expect(q.y).toBeCloseTo(1, 5)
  })

  it('rotates the axes back after a 270 degree turn', () => {
    const p = tiltToPosition(TILT_RANGE_DEG, 0, { beta: 0, gamma: 0 }, 270)
    expect(p.x).toBeCloseTo(1, 5)
    expect(p.y).toBeCloseTo(0, 5)
    const q = tiltToPosition(0, TILT_RANGE_DEG, { beta: 0, gamma: 0 }, 270)
    expect(q.x).toBeCloseTo(0, 5)
    expect(q.y).toBeCloseTo(-1, 5)
  })

  it('inverts both axes for a 180 degree turn', () => {
    const p = tiltToPosition(TILT_RANGE_DEG, TILT_RANGE_DEG, { beta: 0, gamma: 0 }, 180)
    expect(p.x).toBe(-1)
    expect(p.y).toBe(-1)
  })

  it('leaves the axes alone at angle 0', () => {
    const plain = tiltToPosition(10, 20)
    const turned = tiltToPosition(10, 20, { beta: 0, gamma: 0 }, 0)
    expect(turned).toEqual(plain)
  })
})

describe('smoothPoint', () => {
  it('returns the sample when there is no previous position', () => {
    expect(smoothPoint(null, { x: 0.4, y: -0.2 }, 0.3)).toEqual({ x: 0.4, y: -0.2 })
  })

  it('eases toward the sample', () => {
    expect(smoothPoint({ x: 0, y: 0 }, { x: 1, y: 0 }, 0.5).x).toBe(0.5)
  })

  it('alpha 0 holds the previous position', () => {
    expect(smoothPoint({ x: 0.2, y: 0.2 }, { x: 1, y: 1 }, 0).x).toBe(0.2)
  })

  it('alpha 1 snaps to the sample', () => {
    expect(smoothPoint({ x: 0.2, y: 0.2 }, { x: 1, y: 1 }, 1).x).toBe(1)
  })

  it('smooths y independently of x', () => {
    const p = smoothPoint({ x: 0, y: 0.9 }, { x: 1, y: 0 }, 0.5)
    expect(p.x).toBe(0.5)
    expect(p.y).toBeCloseTo(0.45, 5)
  })
})

describe('tray targets', () => {
  it('has five targets: four corners and the centre', () => {
    expect(TRAY_TARGETS).toHaveLength(5)
    expect(TRAY_TARGETS.map((t) => t.key)).toEqual([
      'top-left',
      'top-right',
      'bottom-left',
      'bottom-right',
      'centre',
    ])
  })

  it('puts the centre target at the origin', () => {
    const centre = TRAY_TARGETS.find((t) => t.key === 'centre')
    expect(centre).toEqual({ key: 'centre', x: 0, y: 0 })
  })

  it('measures the distance between two points', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5)
  })

  it('counts a hit inside the radius', () => {
    const target = TRAY_TARGETS[0]!
    expect(hitTarget({ x: target.x + 0.1, y: target.y }, target)).toBe(true)
  })

  it('rejects a ball outside the radius', () => {
    const target = TRAY_TARGETS[0]!
    expect(hitTarget({ x: target.x + 0.9, y: target.y }, target)).toBe(false)
  })

  it('accepts a custom radius', () => {
    const target = TRAY_TARGETS[0]!
    const far = { x: target.x + 0.5, y: target.y }
    expect(hitTarget(far, target, TARGET_RADIUS)).toBe(false)
    expect(hitTarget(far, target, 0.6)).toBe(true)
  })
})

describe('trayReducer', () => {
  it('starts with the ball centred and nothing hit', () => {
    const s = initialTrayState()
    expect(s.position).toEqual({ x: 0, y: 0 })
    expect(targetsHit(s)).toBe(0)
    expect(allTargetsHit(s)).toBe(false)
  })

  it('does not award the centre target to a ball that never left it', () => {
    const s = trayReducer(initialTrayState(), { x: 0, y: 0 })
    expect(targetsHit(s)).toBe(0)
    expect(s.hit[4]).toBe(false)
  })

  it('records a corner the ball reaches', () => {
    const s = trayReducer(initialTrayState(), { x: -0.75, y: -0.75 })
    expect(targetsHit(s)).toBe(1)
    expect(s.hit[0]).toBe(true)
  })

  it('awards the centre once the ball has left and returned', () => {
    const corner = TRAY_TARGETS[3]!
    const left = trayReducer(initialTrayState(), { x: corner.x, y: corner.y })
    const back = trayReducer(left, { x: 0, y: 0 })
    expect(back.hit[4]).toBe(true)
    expect(targetsHit(back)).toBe(2)
  })

  it('keeps a target reached after the ball leaves', () => {
    const first = trayReducer(initialTrayState(), { x: -0.75, y: -0.75 })
    const moved = trayReducer(first, { x: 1, y: 1 })
    expect(targetsHit(moved)).toBe(1)
  })

  it('reaches all five targets', () => {
    let s = initialTrayState()
    for (const t of TRAY_TARGETS) s = trayReducer(s, { x: t.x, y: t.y })
    expect(targetsHit(s)).toBe(5)
    expect(allTargetsHit(s)).toBe(true)
  })

  it('returns the same state for a no-op move', () => {
    const s = initialTrayState()
    expect(trayReducer(s, { x: 0, y: 0 })).toBe(s)
  })

  it('returns a new state when the ball moves', () => {
    const s = initialTrayState()
    const moved = trayReducer(s, { x: 0.5, y: 0.5 })
    expect(moved).not.toBe(s)
    expect(moved.position).toEqual({ x: 0.5, y: 0.5 })
  })
})

describe('gyroscope spin', () => {
  it('needs one full turn', () => {
    expect(SPIN_TARGET_DEG).toBe(360)
  })

  it('accumulates a real turn over time', () => {
    // 90°/s for 1000 ms is 90°, but dt is capped at 100 ms per sample.
    expect(accumulateSpin(0, 90, 100)).toBe(9)
  })

  it('adds to what was already accumulated', () => {
    expect(accumulateSpin(90, 90, 100)).toBe(99)
  })

  // Item 2: a wobble changes sign, so it must cancel instead of filling.
  it('cancels a back-and-forth wobble instead of completing', () => {
    let deg = 0
    for (let i = 0; i < 200; i += 1) {
      deg = accumulateSpin(deg, i % 2 === 0 ? 200 : -200, 100)
    }
    expect(Math.abs(deg)).toBe(0)
    expect(spinDone(deg)).toBe(false)
  })

  it('completes a real turn held in one direction', () => {
    let deg = 0
    for (let i = 0; i < 40; i += 1) deg = accumulateSpin(deg, 90, 100)
    expect(spinDone(deg)).toBe(true)
  })

  // Item 2: the noise floor.
  it('ignores a rate below the dead band', () => {
    expect(accumulateSpin(0, SPIN_DEAD_BAND - 1, 100)).toBe(0)
    expect(accumulateSpin(120, 0, 100)).toBe(120)
  })

  // Item 2: a backgrounded tab must not bank a turn on one sample.
  it('caps a single sample at the maximum dt', () => {
    expect(accumulateSpin(0, 360, SPIN_MAX_DT_MS)).toBeCloseTo(36, 5)
    // Ten minutes in one sample is still one capped step.
    expect(accumulateSpin(0, 360, 600_000)).toBeCloseTo(36, 5)
  })

  it('reports progress as a 0..1 fraction of the absolute turn', () => {
    expect(spinProgress(0)).toBe(0)
    expect(spinProgress(180)).toBe(0.5)
    expect(spinProgress(360)).toBe(1)
    expect(spinProgress(-360)).toBe(1)
  })

  it('clamps progress past a full turn', () => {
    expect(spinProgress(900)).toBe(1)
  })

  it('is done at exactly one turn, either way round', () => {
    expect(spinDone(359)).toBe(false)
    expect(spinDone(360)).toBe(true)
    expect(spinDone(-360)).toBe(true)
  })
})

describe('isFlat', () => {
  it('accepts a phone lying flat', () => {
    expect(isFlat(0, 0)).toBe(true)
    expect(isFlat(12, -18)).toBe(true)
  })

  it('rejects a phone held upright for the tilt game', () => {
    expect(isFlat(60, 0)).toBe(false)
    expect(isFlat(0, 45)).toBe(false)
  })

  it('accepts a custom limit', () => {
    expect(isFlat(30, 0, 40)).toBe(true)
    expect(isFlat(30, 0, 10)).toBe(false)
  })
})

describe('gravityTilt', () => {
  it('reads a phone flat on the table as level on both axes', () => {
    expect(gravityTilt(0, 0, 9.81)).toEqual({ beta: 0, gamma: 0 })
  })

  it('reads a phone held upright as tipped fully forward', () => {
    const t = gravityTilt(0, 9.81, 0)
    expect(t).not.toBeNull()
    expect(Math.abs(t!.beta)).toBeCloseTo(90, 5)
    expect(t!.gamma).toBeCloseTo(0, 5)
  })

  it('reads a phone on its side as rolled fully right', () => {
    const t = gravityTilt(9.81, 0, 0)
    expect(t).not.toBeNull()
    expect(t!.beta).toBeCloseTo(0, 5)
    expect(Math.abs(t!.gamma)).toBeCloseTo(90, 5)
  })

  it('returns null when the vector has no usable direction', () => {
    expect(gravityTilt(0, 0, 0)).toBeNull()
    expect(gravityTilt(Number.NaN, 0, 9.81)).toBeNull()
  })
})

describe('compass heading', () => {
  it('wraps a heading into [0, 360)', () => {
    expect(normaliseHeading(-10)).toBe(350)
    expect(normaliseHeading(370)).toBe(10)
    expect(normaliseHeading(0)).toBe(0)
  })

  it('returns 0 for a non-finite heading', () => {
    expect(normaliseHeading(Number.NaN)).toBe(0)
  })

  it('uses an absolute event reading directly', () => {
    expect(headingFromAbsolute(42)).toBe(42)
    expect(headingFromAbsolute(-10)).toBe(350)
  })

  it('uses webkitCompassHeading directly', () => {
    expect(headingFromWebkit(42)).toBe(42)
    expect(headingFromWebkit(-10)).toBe(350)
  })

  it('measures the smallest difference across north', () => {
    expect(headingDelta(350, 10)).toBe(20)
    expect(headingDelta(10, 350)).toBe(20)
  })

  it('measures an ordinary difference', () => {
    expect(headingDelta(0, 90)).toBe(90)
  })

  it('is zero for the same heading', () => {
    expect(headingDelta(123, 123)).toBe(0)
  })

  it('detects a tester turning around', () => {
    expect(headingMoved([0, 30, 60])).toBe(true)
  })

  it('ignores a change below the threshold', () => {
    expect(headingMoved([0, 5, 10])).toBe(false)
  })

  it('accepts a custom threshold', () => {
    expect(headingMoved([0, 5], 3)).toBe(true)
  })

  it('is false with no samples', () => {
    expect(headingMoved([])).toBe(false)
  })
})

// Item 8: the rotation step needs landscape AND back, and never blocks.
describe('rotationStepDone', () => {
  it('is false until the tester has rotated', () => {
    expect(rotationStepDone(['portrait-primary'])).toBe(false)
  })

  it('is false after only one rotation', () => {
    expect(rotationStepDone(['portrait-primary', 'landscape-primary'])).toBe(false)
  })

  it('is true after landscape and back to portrait', () => {
    expect(rotationStepDone(['portrait-primary', 'landscape-primary', 'portrait-primary'])).toBe(
      true,
    )
  })

  it('is false with nothing seen', () => {
    expect(rotationStepDone([])).toBe(false)
  })
})

describe('motionPassRule', () => {
  it('passes when both parts are complete', () => {
    expect(
      motionPassRule({
        tiltAvailable: true,
        spinAvailable: true,
        allTargets: true,
        spinComplete: true,
      }),
    ).toBe(true)
  })

  it('passes on the tilt game alone when there is no gyroscope', () => {
    expect(
      motionPassRule({
        tiltAvailable: true,
        spinAvailable: false,
        allTargets: true,
        spinComplete: false,
      }),
    ).toBe(true)
  })

  it('passes on the spin alone when there is no accelerometer', () => {
    expect(
      motionPassRule({
        tiltAvailable: false,
        spinAvailable: true,
        allTargets: false,
        spinComplete: true,
      }),
    ).toBe(true)
  })

  it('fails while the tilt game is unfinished', () => {
    expect(
      motionPassRule({
        tiltAvailable: true,
        spinAvailable: false,
        allTargets: false,
        spinComplete: false,
      }),
    ).toBe(false)
  })

  it('fails while the spin is unfinished', () => {
    expect(
      motionPassRule({
        tiltAvailable: false,
        spinAvailable: true,
        allTargets: false,
        spinComplete: false,
      }),
    ).toBe(false)
  })

  it('fails when the device can do neither', () => {
    expect(
      motionPassRule({
        tiltAvailable: false,
        spinAvailable: false,
        allTargets: false,
        spinComplete: false,
      }),
    ).toBe(false)
  })
})
