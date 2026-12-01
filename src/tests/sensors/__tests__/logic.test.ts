import { describe, it, expect } from 'vitest';
import {
  lowPassFilter,
  lowPassVector,
  tiltFromAcceleration,
  estimateSampleRate,
  initialAvailabilityState,
  availabilityReducer,
  reduceSensorList,
  sensorSummary,
  clamp,
  vectorMagnitude,
  isGravityInSpec,
  bubbleOffset,
  deviceTransform,
  windowPoints,
  chartPolyline,
  sensorStatusKey,
  sensorStateKey,
  sensorBadgeTone,
  sensorDisplayStatus,
  GRAVITY_NOMINAL,
} from '../logic';
import type { SensorKey } from '../logic';

describe('lowPassFilter', () => {
  it('returns the sample when previous is null', () => {
    expect(lowPassFilter(null, 42, 0.5)).toBe(42);
  });

  it('smooths toward the new sample', () => {
    expect(lowPassFilter(0, 10, 0.5)).toBe(5);
  });

  it('alpha 0 keeps previous value', () => {
    expect(lowPassFilter(7, 100, 0)).toBe(7);
  });

  it('alpha 1 returns the new sample', () => {
    expect(lowPassFilter(7, 100, 1)).toBe(100);
  });

  it('clamps alpha outside [0,1]', () => {
    expect(lowPassFilter(0, 10, 2)).toBe(10);
    expect(lowPassFilter(0, 10, -1)).toBe(0);
  });
});

describe('lowPassVector', () => {
  it('returns sample copy when previous is null', () => {
    const s = { x: 1, y: 2, z: 3 };
    const out = lowPassVector(null, s, 0.5);
    expect(out).toEqual(s);
    expect(out).not.toBe(s);
  });

  it('smooths each component', () => {
    expect(lowPassVector({ x: 0, y: 0, z: 0 }, { x: 10, y: 10, z: 10 }, 0.5)).toEqual({
      x: 5,
      y: 5,
      z: 5,
    });
  });
});

describe('tiltFromAcceleration', () => {
  it('returns zero tilt when level', () => {
    const t = tiltFromAcceleration({ x: 0, y: 0, z: 9.81 });
    expect(t.pitch).toBeCloseTo(0, 6);
    expect(t.roll).toBeCloseTo(0, 6);
  });

  it('rolls when y dominates', () => {
    const t = tiltFromAcceleration({ x: 0, y: 9.81, z: 0 });
    expect(t.roll).toBeCloseTo(90, 6);
  });

  it('pitches when x dominates', () => {
    const t = tiltFromAcceleration({ x: 9.81, y: 0, z: 0 });
    expect(t.pitch).toBeCloseTo(-90, 6);
  });

  it('never produces NaN or Infinity', () => {
    const t = tiltFromAcceleration({ x: 0, y: 0, z: 0 });
    expect(Number.isFinite(t.pitch)).toBe(true);
    expect(Number.isFinite(t.roll)).toBe(true);
  });
});

describe('estimateSampleRate', () => {
  it('returns null with fewer than 2 samples', () => {
    expect(estimateSampleRate([])).toBeNull();
    expect(estimateSampleRate([100])).toBeNull();
  });

  it('estimates 100 Hz for 10 ms intervals', () => {
    const ts = [0, 10, 20, 30, 40];
    expect(estimateSampleRate(ts)).toBeCloseTo(100, 6);
  });

  it('ignores non-positive deltas', () => {
    const ts = [0, 10, 10, 20];
    expect(estimateSampleRate(ts)).toBeCloseTo(100, 6);
  });

  it('returns null when no positive deltas', () => {
    expect(estimateSampleRate([5, 5, 5])).toBeNull();
  });

  it('stays ~100 Hz despite a long gap (median)', () => {
    const ts = [0, 10, 20, 30, 40, 50, 510, 520, 530];
    expect(estimateSampleRate(ts)).toBeCloseTo(100, 6);
  });
});

describe('availability reducer', () => {
  it('starts all unknown with no active sensors', () => {
    const s = initialAvailabilityState();
    expect(sensorSummary(s)).toBe('pending');
  });

  it('api present marks sensor unknown (pending reading)', () => {
    const s = availabilityReducer(initialAvailabilityState(), {
      type: 'api',
      sensor: 'accelerometer',
      present: true,
    });
    expect(s.sensors.accelerometer.status).toBe('unknown');
    expect(s.sensors.accelerometer.apiPresent).toBe(true);
    expect(sensorSummary(s)).toBe('pending');
  });

  it('api missing marks api-missing', () => {
    const s = availabilityReducer(initialAvailabilityState(), {
      type: 'api',
      sensor: 'gyroscope',
      present: false,
    });
    expect(s.sensors.gyroscope.status).toBe('api-missing');
    expect(s.sensors.gyroscope.apiPresent).toBe(false);
  });

  it('a real reading with value activates the sensor', () => {
    let s = availabilityReducer(initialAvailabilityState(), {
      type: 'api',
      sensor: 'accelerometer',
      present: true,
    });
    s = availabilityReducer(s, {
      type: 'reading',
      sensor: 'accelerometer',
      timestampMs: 100,
      hasValue: true,
    });
    expect(s.sensors.accelerometer.status).toBe('active');
    expect(s.sensors.accelerometer.lastReadingMs).toBe(100);
    expect(sensorSummary(s)).toBe('some-active');
  });

  it('a null reading does not activate', () => {
    let s = availabilityReducer(initialAvailabilityState(), {
      type: 'api',
      sensor: 'accelerometer',
      present: true,
    });
    s = availabilityReducer(s, {
      type: 'reading',
      sensor: 'accelerometer',
      timestampMs: 100,
      hasValue: false,
    });
    expect(s.sensors.accelerometer.status).toBe('unknown');
  });

  it('error maps NotAllowedError to denied', () => {
    let s = availabilityReducer(initialAvailabilityState(), {
      type: 'api',
      sensor: 'magnetometer',
      present: true,
    });
    s = availabilityReducer(s, {
      type: 'error',
      sensor: 'magnetometer',
      errorName: 'NotAllowedError',
    });
    expect(s.sensors.magnetometer.status).toBe('denied');
  });

  it('error maps NotReadableError to error', () => {
    let s = availabilityReducer(initialAvailabilityState(), {
      type: 'api',
      sensor: 'magnetometer',
      present: true,
    });
    s = availabilityReducer(s, {
      type: 'error',
      sensor: 'magnetometer',
      errorName: 'NotReadableError',
    });
    expect(s.sensors.magnetometer.status).toBe('error');
  });

  it('tick still times out a pending sensor with no reading', () => {
    const windowMs = 100;
    let s = initialAvailabilityState(windowMs);
    s = availabilityReducer(s, { type: 'api', sensor: 'accelerometer', present: true });
    for (const sn of ['deviceOrientation', 'deviceMotion', 'gyroscope', 'magnetometer', 'ambientLight'] as SensorKey[]) {
      s = availabilityReducer(s, { type: 'api', sensor: sn, present: false });
    }
    s = availabilityReducer(s, { type: 'tick', nowMs: 0 });
    s = availabilityReducer(s, { type: 'tick', nowMs: 150 });
    expect(s.sensors.accelerometer.status).toBe('no-data');
    expect(sensorSummary(s)).toBe('none-detected');
    // N1: the raw status is 'no-data', but nothing was ever asked, so the
    // displayed status stays "not requested" and neutral.
    const shown = sensorDisplayStatus(s.sensors.accelerometer);
    expect(shown).toBe('unknown');
    expect(sensorBadgeTone(shown)).toBe('neutral');
    expect(sensorStateKey(shown)).toBe('tests.sensors.statePending');
  });

  it('N1: an unprompted denial or error reads as not requested', () => {
    // Chromium's generic Accelerometer constructor throws NotAllowedError on
    // load, with no prompt. That must not be shown as a red "Denied".
    const denied = availabilityReducer(initialAvailabilityState(), {
      type: 'error',
      sensor: 'accelerometer',
      errorName: 'NotAllowedError',
    });
    expect(denied.sensors.accelerometer.status).toBe('denied');
    expect(sensorDisplayStatus(denied.sensors.accelerometer)).toBe('unknown');
    expect(sensorBadgeTone(sensorDisplayStatus(denied.sensors.accelerometer))).toBe('neutral');
    expect(sensorStateKey(sensorDisplayStatus(denied.sensors.accelerometer))).toBe(
      'tests.sensors.statePending',
    );

    // Once the user has been asked, the same denial is real and reads danger.
    expect(sensorDisplayStatus(denied.sensors.accelerometer, true)).toBe('denied');
    expect(sensorBadgeTone(sensorDisplayStatus(denied.sensors.accelerometer, true))).toBe('danger');

    const errored = availabilityReducer(initialAvailabilityState(), {
      type: 'error',
      sensor: 'gyroscope',
      errorName: 'Error',
    });
    expect(sensorDisplayStatus(errored.sensors.gyroscope)).toBe('unknown');
    expect(sensorDisplayStatus(errored.sensors.gyroscope, true)).toBe('error');
  });

  it('tick keeps active sensor active while readings are fresh', () => {
    const windowMs = 100;
    let s = initialAvailabilityState(windowMs);
    s = availabilityReducer(s, { type: 'api', sensor: 'accelerometer', present: true });
    s = availabilityReducer(s, {
      type: 'reading',
      sensor: 'accelerometer',
      timestampMs: 50,
      hasValue: true,
    });
    s = availabilityReducer(s, { type: 'tick', nowMs: 100 });
    expect(s.sensors.accelerometer.status).toBe('active');
  });

  // N1: a sensor that did answer and then went quiet is genuinely "no data".
  it('displays no-data for a sensor that answered and went quiet', () => {
    const windowMs = 100;
    let s = initialAvailabilityState(windowMs);
    s = availabilityReducer(s, { type: 'api', sensor: 'accelerometer', present: true });
    s = availabilityReducer(s, {
      type: 'reading',
      sensor: 'accelerometer',
      timestampMs: 50,
      hasValue: true,
    });
    s = availabilityReducer(s, { type: 'tick', nowMs: 200 });
    const shown = sensorDisplayStatus(s.sensors.accelerometer);
    expect(shown).toBe('no-data');
    expect(sensorBadgeTone(shown)).toBe('warning');
    expect(sensorStateKey(shown)).toBe('tests.sensors.stateNoData');
  });

  it('tick marks active sensor no-data after a gap', () => {
    const windowMs = 100;
    let s = initialAvailabilityState(windowMs);
    s = availabilityReducer(s, { type: 'api', sensor: 'accelerometer', present: true });
    s = availabilityReducer(s, {
      type: 'reading',
      sensor: 'accelerometer',
      timestampMs: 50,
      hasValue: true,
    });
    s = availabilityReducer(s, { type: 'tick', nowMs: 200 });
    expect(s.sensors.accelerometer.status).toBe('no-data');
  });

  it('reset restores windowMs and unknown state', () => {
    let s = initialAvailabilityState(200);
    s = availabilityReducer(s, { type: 'api', sensor: 'accelerometer', present: true });
    s = availabilityReducer(s, { type: 'reset' });
    expect(s.windowMs).toBe(200);
    expect(s.sensors.accelerometer.status).toBe('unknown');
    expect(s.sensors.accelerometer.apiPresent).toBe(false);
  });

  it('reduceSensorList only sets api presence, not active', () => {
    const s = reduceSensorList(
      [
        ['accelerometer', true],
        ['gyroscope', false],
      ],
      100,
    );
    expect(s.sensors.accelerometer.status).toBe('unknown');
    expect(s.sensors.accelerometer.apiPresent).toBe(true);
    expect(s.sensors.gyroscope.status).toBe('api-missing');
    expect(sensorSummary(s)).toBe('pending');
  });

  it('realistic sequence: desktop apis present but no readings -> none-detected', () => {
    const w = 50;
    let s = initialAvailabilityState(w);
    const sensors: SensorKey[] = ['deviceOrientation', 'deviceMotion'];
    for (const sn of sensors) {
      s = availabilityReducer(s, { type: 'api', sensor: sn, present: true });
    }
    for (const sn of ['accelerometer', 'gyroscope', 'magnetometer', 'ambientLight'] as SensorKey[]) {
      s = availabilityReducer(s, { type: 'api', sensor: sn, present: false });
    }
    s = availabilityReducer(s, { type: 'tick', nowMs: 0 });
    s = availabilityReducer(s, { type: 'tick', nowMs: 100 });
    expect(sensorSummary(s)).toBe('none-detected');
  });

  it('realistic sequence: one real reading yields some-active', () => {
    const w = 50;
    let s = initialAvailabilityState(w);
    s = availabilityReducer(s, { type: 'api', sensor: 'accelerometer', present: true });
    s = availabilityReducer(s, {
      type: 'reading',
      sensor: 'accelerometer',
      timestampMs: 10,
      hasValue: true,
    });
    expect(sensorSummary(s)).toBe('some-active');
  });

  it('screenOrientation and vibration are not in the sensor set', () => {
    const s = initialAvailabilityState();
    expect(Object.prototype.hasOwnProperty.call(s.sensors, 'screenOrientation')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(s.sensors, 'vibration')).toBe(false);
  });
});

describe('wave 3 helpers: clamp / magnitude / gravity', () => {
  it('clamp bounds values and handles NaN', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(50, 0, 10)).toBe(10);
    expect(clamp(Number.NaN, 0, 10)).toBe(0);
  });

  it('vectorMagnitude computes the euclidean norm', () => {
    expect(vectorMagnitude({ x: 3, y: 4, z: 0 })).toBeCloseTo(5, 6);
    expect(vectorMagnitude({ x: 0, y: 0, z: 0 })).toBe(0);
  });

  it('isGravityInSpec accepts the 9.3–10.3 band only', () => {
    expect(isGravityInSpec(9.8)).toBe(true);
    expect(isGravityInSpec(9.3)).toBe(true);
    expect(isGravityInSpec(10.3)).toBe(true);
    expect(isGravityInSpec(9.29)).toBe(false);
    expect(isGravityInSpec(10.31)).toBe(false);
    expect(isGravityInSpec(Number.NaN)).toBe(false);
  });

  it('bubbleOffset is zero for a zero vector', () => {
    expect(bubbleOffset({ x: 0, y: 0, z: 0 })).toEqual({ x: 0, y: 0 });
  });

  it('bubbleOffset points down (positive y) when gravity pulls up on y', () => {
    const b = bubbleOffset({ x: 0, y: -GRAVITY_NOMINAL, z: 0 });
    expect(b.x).toBeCloseTo(0, 6);
    expect(b.y).toBeCloseTo(1, 6);
  });

  it('bubbleOffset clamps to the unit disc', () => {
    expect(bubbleOffset({ x: 100, y: 0, z: 0 }).x).toBe(1);
  });
});

describe('wave 3 helpers: device transform', () => {
  it('builds rotateX/rotateY/rotateZ from beta/alpha/gamma', () => {
    expect(deviceTransform(10, 20, 30)).toBe(
      'rotateX(20.00deg) rotateY(30.00deg) rotateZ(-10.00deg)',
    );
  });

  it('falls back to zero for non-finite input', () => {
    expect(deviceTransform(Number.NaN, Number.POSITIVE_INFINITY, 0)).toBe(
      'rotateX(0.00deg) rotateY(0.00deg) rotateZ(0.00deg)',
    );
  });
});

describe('wave 3 helpers: chart geometry', () => {
  it('windowPoints keeps only samples inside the window', () => {
    const pts = [
      { t: 0, value: 1 },
      { t: 5000, value: 2 },
      { t: 10000, value: 3 },
    ];
    expect(windowPoints(pts, 10000, 5000)).toEqual([
      { t: 5000, value: 2 },
      { t: 10000, value: 3 },
    ]);
  });

  it('chartPolyline is empty with no points', () => {
    expect(chartPolyline([], 100, 50, 100, 50, 0, 1)).toBe('');
    expect(chartPolyline([{ t: 100, value: 1 }], 100, 50, 0, 50, 0, 1)).toBe('');
  });

  it('chartPolyline maps oldest to the left and newest to the right', () => {
    const out = chartPolyline(
      [
        { t: 50, value: 0 },
        { t: 100, value: 1 },
      ],
      100,
      50,
      100,
      50,
      0,
      1,
    );
    const coords = out.split(' ').map((p) => p.split(',').map(Number));
    expect(coords[0]![0]).toBeCloseTo(0, 1);
    expect(coords[1]![0]).toBeCloseTo(100, 1);
    expect(coords[1]![1]).toBeCloseTo(0, 1);
  });

  it('chartPolyline clamps values outside the domain', () => {
    const out = chartPolyline([{ t: 100, value: 5 }], 100, 50, 100, 50, 0, 1);
    const coords = out.split(' ').map((p) => p.split(',').map(Number));
    expect(coords[0]![1]).toBeCloseTo(0, 1);
  });
});

describe('wave 3 helpers: status mapping', () => {
  it('maps statuses to i18n keys', () => {
    expect(sensorStatusKey('active')).toBe('tests.sensors.statusActive');
    expect(sensorStatusKey('api-missing')).toBe('tests.sensors.statusApiMissing');
    expect(sensorStatusKey('no-data')).toBe('tests.sensors.statusNoData');
    expect(sensorStatusKey('denied')).toBe('tests.sensors.statusDenied');
    expect(sensorStatusKey('error')).toBe('tests.sensors.statusError');
    expect(sensorStatusKey('unknown')).toBe('tests.sensors.statusPending');
  });

  it('maps statuses to badge tones', () => {
    expect(sensorBadgeTone('active')).toBe('success');
    // N1: "not requested yet" is neutral, not an amber warning.
    expect(sensorBadgeTone('unknown')).toBe('neutral');
    expect(sensorBadgeTone('no-data')).toBe('warning');
    expect(sensorBadgeTone('denied')).toBe('danger');
    expect(sensorBadgeTone('error')).toBe('danger');
    expect(sensorBadgeTone('api-missing')).toBe('neutral');
  });

  // N2: one vocabulary for both the availability list and the Readings rows.
  it('maps every status to the shared state vocabulary', () => {
    expect(sensorStateKey('active')).toBe('tests.sensors.stateActive');
    expect(sensorStateKey('unknown')).toBe('tests.sensors.statePending');
    expect(sensorStateKey('no-data')).toBe('tests.sensors.stateNoData');
    expect(sensorStateKey('denied')).toBe('tests.sensors.stateDenied');
    expect(sensorStateKey('error')).toBe('tests.sensors.stateError');
    expect(sensorStateKey('api-missing')).toBe('tests.sensors.stateUnavailable');
  });
});
