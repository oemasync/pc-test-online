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
  accumulateSpin,
  spinProgress,
  spinDone,
  normaliseHeading,
  headingFromAlpha,
  headingFromWebkit,
  headingDelta,
  headingMoved,
  screenOrientationChanged,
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

  // The ball starts on the centre, so the centre target must be earned by
  // leaving it and coming back — it never lights for free.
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
    // The bottom-right corner and then the centre.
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

  it('accumulates absolute rotation over time', () => {
    // 90°/s for 1000 ms is 90°.
    expect(accumulateSpin(0, 90, 1000)).toBe(90)
  })

  it('accumulates in the other direction too', () => {
    expect(accumulateSpin(0, -90, 1000)).toBe(90)
  })

  it('adds to what was already accumulated', () => {
    expect(accumulateSpin(90, 90, 1000)).toBe(180)
  })

  it('reports progress as a 0..1 fraction', () => {
    expect(spinProgress(0)).toBe(0)
    expect(spinProgress(180)).toBe(0.5)
    expect(spinProgress(360)).toBe(1)
  })

  it('clamps progress past a full turn', () => {
    expect(spinProgress(900)).toBe(1)
  })

  it('is done at exactly one turn', () => {
    expect(spinDone(359)).toBe(false)
    expect(spinDone(360)).toBe(true)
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

  it('complements alpha into a clockwise heading', () => {
    // alpha grows counter-clockwise: alpha 90 is west, heading 270.
    expect(headingFromAlpha(90)).toBe(270)
    expect(headingFromAlpha(0)).toBe(0)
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

describe('screenOrientationChanged', () => {
  it('detects a rotation', () => {
    expect(screenOrientationChanged('landscape-primary', 'portrait-primary')).toBe(true)
  })

  it('is false when the type is unchanged', () => {
    expect(screenOrientationChanged('portrait-primary', 'portrait-primary')).toBe(false)
  })

  it('is false until both readings exist', () => {
    expect(screenOrientationChanged('', 'portrait-primary')).toBe(false)
    expect(screenOrientationChanged('portrait-primary', '')).toBe(false)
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
