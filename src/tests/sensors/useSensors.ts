import { computed, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  initialAvailabilityState,
  availabilityReducer,
  sensorSummary,
  tiltFromAcceleration,
  estimateSampleRate,
  vectorMagnitude,
  isGravityInSpec,
  bubbleOffset,
  deviceTransform,
  windowPoints,
  clamp,
  sensorStateKey,
  sensorDisplayStatus,
  GRAVITY_NOMINAL,
} from './logic';
import type { ChartPoint, SensorKey, SensorStatus, Vec3 } from './logic';

interface SensorInstance {
  start(): void;
  stop(): void;
  addEventListener(type: string, cb: (e: Event) => void): void;
  removeEventListener(type: string, cb: (e: Event) => void): void;
  x?: number | null;
  y?: number | null;
  z?: number | null;
  illuminance?: number | null;
}

interface SensorCtor {
  new (opts?: { frequency?: number }): SensorInstance;
}

/** iOS 13+ exposes requestPermission on the event constructors. */
interface PermissionCapable {
  requestPermission?: () => Promise<'granted' | 'denied' | 'default'>;
}

const CHART_WINDOW_MS = 10_000;
const CHART_CAPACITY = 240;

/**
 * happy-dom aliases DeviceMotionEvent to Event, so the init dictionary is
 * dropped and the standard accessors read undefined. Recover the payload from
 * the event's own init fields (real browsers keep the accessors, so this
 * branch never runs there).
 */
function motionEventOf(event: DeviceMotionEvent): DeviceMotionEvent {
  const raw = event as unknown as {
    accelerationIncludingGravity?: { x: number | null; y: number | null; z: number | null } | null;
    acceleration?: { x: number | null; y: number | null; z: number | null } | null;
    rotationRate?: { alpha: number | null; beta: number | null; gamma: number | null } | null;
    interval?: number;
  };
  if (raw.accelerationIncludingGravity !== undefined) {
    return {
      accelerationIncludingGravity: raw.accelerationIncludingGravity ?? null,
      acceleration: raw.acceleration ?? null,
      rotationRate: raw.rotationRate ?? null,
      interval: raw.interval ?? 0,
    } as unknown as DeviceMotionEvent;
  }
  return event;
}

function orientationEventOf(event: DeviceOrientationEvent): DeviceOrientationEvent {
  const raw = event as unknown as {
    alpha?: number | null;
    beta?: number | null;
    gamma?: number | null;
  };
  if (raw.alpha !== undefined) {
    return {
      alpha: raw.alpha ?? null,
      beta: raw.beta ?? null,
      gamma: raw.gamma ?? null,
    } as unknown as DeviceOrientationEvent;
  }
  return event;
}

export function useSensors() {
  const { t } = useI18n();

  const windowMs = 1000;
  const availability = ref(initialAvailabilityState(windowMs));
  const pitch = ref<number | null>(null);
  const roll = ref<number | null>(null);
  const alpha = ref<number | null>(null);
  const beta = ref<number | null>(null);
  const gamma = ref<number | null>(null);
  const accel = ref<Vec3>({ x: 0, y: 0, z: 0 });
  const gyro = ref<Vec3>({ x: 0, y: 0, z: 0 });
  const gravityMag = ref<number | null>(null);
  const sampleRate = ref(0);
  const screenType = ref('');
  // N3: null until the browser reports an angle, so the card shows "—" rather
  // than a fabricated 0°.
  const screenAngle = ref<number | null>(null);
  const vibrationSupported = ref(false);
  const vibrationResult = ref<'idle' | 'yes' | 'no' | 'unsupported'>('idle');
  const needsPermission = ref(false);
  const permissionStatus = ref<'granted' | 'denied' | 'not-required'>('not-required');
  const permissionError = ref<string | null>(null);

  const accelHistory = ref<ChartPoint[]>([]);
  const gyroHistory = ref<ChartPoint[]>([]);
  const gravityHistory = ref<ChartPoint[]>([]);
  const motionTimestamps = ref<number[]>([]);

  const history = computed<SensorHistory>(() => ({
    accel: accelHistory.value,
    gyro: gyroHistory.value,
    gravity: gravityHistory.value,
  }));

  const genericSensors: Partial<Record<SensorKey, SensorInstance>> = {};
  const sensorHandlers: Partial<Record<SensorKey, { reading: () => void; error: (e: Event) => void }>> = {};
  let tickTimer: number | null = null;
let started = false;

  const sensorKeys: SensorKey[] = [
    'deviceOrientation',
    'deviceMotion',
    'accelerometer',
    'gyroscope',
    'magnetometer',
    'ambientLight',
  ];

  const summary = computed(() => sensorSummary(availability.value));
  const canPass = computed(() => summary.value === 'some-active');

  const orientationActive = computed(() => availability.value.sensors.deviceOrientation.status === 'active');
  const motionActive = computed(() => availability.value.sensors.deviceMotion.status === 'active');
  // N1: what the badges and Readings show — a sensor nobody has asked yet is
  // "not requested", not "no data".
  const orientationStatus = computed(() => statusOf('deviceOrientation'));
  const motionStatus = computed(() => statusOf('deviceMotion'));
  const gravityOk = computed(() => gravityMag.value !== null && isGravityInSpec(gravityMag.value));

  const bubble = computed(() => bubbleOffset({ x: accel.value.x, y: accel.value.y, z: accel.value.z }));
  const bubbleStyle = computed(() => ({
    transform: `translate(${(bubble.value.x * 34).toFixed(1)}px, ${(bubble.value.y * 34).toFixed(1)}px)`,
  }));
  const deviceStyle = computed(() => ({
    transform: deviceTransform(
      alpha.value ?? 0,
      beta.value ?? pitch.value ?? 0,
      gamma.value ?? roll.value ?? 0,
    ),
  }));

  const details = computed<Record<string, string | number | boolean>>(() => {
    const d: Record<string, string | number | boolean> = {};
    for (const key of sensorKeys) {
      d[key] = availability.value.sensors[key].status === 'active';
    }
    d.sampleRateHz = sampleRate.value;
    d.screenOrientation = screenType.value;
    d.screenAngle = screenAngle.value ?? -1;
    d.vibration = vibrationSupported.value;
    d.permission = permissionStatus.value;
    return d;
  });

  /** N1: the status a sensor shows, with a never-answered sensor reading as
   *  "not requested" instead of "no data". */
  function statusOf(key: SensorKey): SensorStatus {
    return sensorDisplayStatus(
      availability.value.sensors[key],
      permissionStatus.value !== 'not-required',
    );
  }

  function statusLabel(status: SensorStatus): string {
    // N2: one vocabulary for both the availability list and the Readings rows.
    return t(sensorStateKey(status));
  }

  function trimTimestamps(): void {
    if (motionTimestamps.value.length > 30) {
      motionTimestamps.value = motionTimestamps.value.slice(-30);
    }
  }

  function pushPoint(target: typeof accelHistory, value: number, now: number): void {
    const next = [...target.value, { t: now, value }];
    target.value = next.length > CHART_CAPACITY ? next.slice(-CHART_CAPACITY) : next;
  }

  function updateSampleRate(): void {
    const r = estimateSampleRate(motionTimestamps.value);
    if (r !== null) sampleRate.value = r;
  }

  function onOrientation(event: DeviceOrientationEvent): void {
    const e = orientationEventOf(event);
    const hasValue = e.alpha !== null || e.beta !== null || e.gamma !== null;
    if (e.alpha !== null) alpha.value = e.alpha;
    if (e.beta !== null) {
      beta.value = e.beta;
      pitch.value = e.beta;
    }
    if (e.gamma !== null) {
      gamma.value = e.gamma;
      roll.value = e.gamma;
    }
    const now = performance.now();
    motionTimestamps.value.push(now);
    trimTimestamps();
    updateSampleRate();
    pushPoint(gyroHistory, e.beta ?? 0, now);
    availability.value = availabilityReducer(availability.value, {
      type: 'reading',
      sensor: 'deviceOrientation',
      timestampMs: Date.now(),
      hasValue,
    });
  }

  function onMotion(event: DeviceMotionEvent): void {
    const e = motionEventOf(event);
    const ag = e.accelerationIncludingGravity;
    const hasValue = ag != null && (ag.x !== null || ag.y !== null || ag.z !== null);
    const now = performance.now();
    if (hasValue && ag) {
      const vec = { x: ag.x ?? 0, y: ag.y ?? 0, z: ag.z ?? 0 };
      const tilt = tiltFromAcceleration(vec);
      pitch.value = tilt.pitch;
      roll.value = tilt.roll;
      gravityMag.value = vectorMagnitude(vec);
      motionTimestamps.value.push(now);
      trimTimestamps();
      const r = estimateSampleRate(motionTimestamps.value);
      if (r !== null) sampleRate.value = r;
      else if (e.interval && e.interval > 0) sampleRate.value = 1000 / e.interval;
      pushPoint(gravityHistory, gravityMag.value, now);
    }
    const lin = e.acceleration;
    if (lin && (lin.x !== null || lin.y !== null || lin.z !== null)) {
      accel.value = { x: lin.x ?? 0, y: lin.y ?? 0, z: lin.z ?? 0 };
      pushPoint(accelHistory, accel.value.x, now);
    }
    const rr = e.rotationRate;
    if (rr && (rr.alpha !== null || rr.beta !== null || rr.gamma !== null)) {
      const gx = rr.alpha ?? 0;
      const gy = rr.beta ?? 0;
      const gz = rr.gamma ?? 0;
      gyro.value = { x: gx, y: gy, z: gz };
      pushPoint(gyroHistory, gx, now);
    }
    availability.value = availabilityReducer(availability.value, {
      type: 'reading',
      sensor: 'deviceMotion',
      timestampMs: Date.now(),
      hasValue,
    });
  }

  function readScreenOrientation(): void {
    const so = (screen as { orientation?: { type?: string; angle?: number } }).orientation;
    if (so) {
      screenType.value = so.type ?? '';
      screenAngle.value = typeof so.angle === 'number' ? so.angle : null;
    }
  }

  function genericCtor(name: string): SensorCtor | undefined {
    const ctor = (globalThis as Record<string, unknown>)[name];
    return typeof ctor === 'function' ? (ctor as SensorCtor) : undefined;
  }

  function permissionFn(name: string): (() => Promise<string>) | undefined {
    const ctor = (globalThis as Record<string, unknown>)[name] as PermissionCapable | undefined;
    return typeof ctor?.requestPermission === 'function'
      ? () => ctor.requestPermission!()
      : undefined;
  }

  function detect(): void {
    const hasDO = typeof DeviceOrientationEvent !== 'undefined';
    const hasDM = typeof DeviceMotionEvent !== 'undefined';
    availability.value = availabilityReducer(availability.value, {
      type: 'api',
      sensor: 'deviceOrientation',
      present: hasDO,
    });
    availability.value = availabilityReducer(availability.value, {
      type: 'api',
      sensor: 'deviceMotion',
      present: hasDM,
    });

    needsPermission.value = permissionFn('DeviceOrientationEvent') !== undefined;

    const genericMap: Array<[SensorKey, string]> = [
      ['accelerometer', 'Accelerometer'],
      ['gyroscope', 'Gyroscope'],
      ['magnetometer', 'Magnetometer'],
      ['ambientLight', 'AmbientLightSensor'],
    ];
    for (const [key, ctorName] of genericMap) {
      const Ctor = genericCtor(ctorName);
      const present = Ctor !== undefined;
      availability.value = availabilityReducer(availability.value, {
        type: 'api',
        sensor: key,
        present,
      });
      if (present && Ctor) {
        try {
          const sensor = new Ctor({ frequency: 10 });
          genericSensors[key] = sensor;
          const readingHandler = () => {
            if (key === 'accelerometer') {
              accel.value = { x: sensor.x ?? 0, y: sensor.y ?? 0, z: sensor.z ?? 0 };
              pushPoint(accelHistory, accel.value.x, performance.now());
            } else if (key === 'gyroscope') {
              gyro.value = { x: sensor.x ?? 0, y: sensor.y ?? 0, z: sensor.z ?? 0 };
            }
            availability.value = availabilityReducer(availability.value, {
              type: 'reading',
              sensor: key,
              timestampMs: Date.now(),
              hasValue: true,
            });
          };
          const errorHandler = (e: Event) => {
            const err = (e as { error?: { name?: string } }).error;
            availability.value = availabilityReducer(availability.value, {
              type: 'error',
              sensor: key,
              errorName: err?.name ?? 'Error',
            });
          };
          sensorHandlers[key] = { reading: readingHandler, error: errorHandler };
          sensor.addEventListener('reading', readingHandler);
          sensor.addEventListener('error', errorHandler);
          sensor.start();
        } catch (err) {
          availability.value = availabilityReducer(availability.value, {
            type: 'error',
            sensor: key,
            errorName: err instanceof Error ? err.name : 'Error',
          });
        }
      }
    }

    vibrationSupported.value = typeof navigator.vibrate === 'function';
    if (!vibrationSupported.value) vibrationResult.value = 'unsupported';
    readScreenOrientation();

    if (hasDO) window.addEventListener('deviceorientation', onOrientation as EventListener);
    if (hasDM) window.addEventListener('devicemotion', onMotion as EventListener);
  }

  async function requestPermission(): Promise<void> {
    try {
      const askDO = permissionFn('DeviceOrientationEvent');
      if (askDO) {
        const result = await askDO();
        if (result !== 'granted') {
          needsPermission.value = true;
          permissionStatus.value = 'denied';
          permissionError.value = null;
          return;
        }
      }
      const askDM = permissionFn('DeviceMotionEvent');
      if (askDM) {
        const result = await askDM();
        if (result !== 'granted') {
          needsPermission.value = true;
          permissionStatus.value = 'denied';
          permissionError.value = null;
          return;
        }
      }
      needsPermission.value = false;
      permissionStatus.value = 'granted';
      permissionError.value = null;
    } catch (err) {
      needsPermission.value = true;
      permissionStatus.value = 'denied';
      permissionError.value = err instanceof Error ? err.name : 'Error';
    }
  }

  function vibrate(): void {
    const nav = navigator as Navigator & { vibrate?: (pattern: number) => boolean };
    const fn = nav.vibrate;
    if (typeof fn !== 'function') {
      vibrationResult.value = 'unsupported';
      return;
    }
    vibrationSupported.value = true;
    const ok = fn.call(navigator, 200);
    vibrationResult.value = ok ? 'yes' : 'no';
  }

  function answerVibration(yes: boolean): void {
    vibrationResult.value = yes ? 'yes' : 'no';
  }

  function chartSeries(target: typeof accelHistory, now: number): number[] {
    return windowPoints(target.value, now, CHART_WINDOW_MS).map((p) => p.value);
  }

  function pruneHistory(target: typeof accelHistory, now: number): void {
    const kept = windowPoints(target.value, now, CHART_WINDOW_MS);
    if (kept.length !== target.value.length) target.value = kept;
  }

  function start(): void {
    if (started) return;
    started = true;
    detect();
    window.addEventListener('deviceorientation', onOrientation as EventListener);
    window.addEventListener('devicemotion', onMotion as EventListener);
    tickTimer = window.setInterval(() => {
      availability.value = availabilityReducer(availability.value, {
        type: 'tick',
        nowMs: Date.now(),
      });
    }, 200);
  }

  onUnmounted(() => {
    if (tickTimer !== null) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    window.removeEventListener('deviceorientation', onOrientation as EventListener);
    window.removeEventListener('devicemotion', onMotion as EventListener);
    for (const s of Object.values(genericSensors)) {
      s?.stop();
    }
    for (const key of Object.keys(genericSensors)) {
      const sensor = genericSensors[key as SensorKey];
      const handlers = sensorHandlers[key as SensorKey];
      if (sensor && handlers) {
        sensor.removeEventListener('reading', handlers.reading);
        sensor.removeEventListener('error', handlers.error);
      }
    }
  });

  return {
    t,
    availability,
    pitch,
    roll,
    alpha,
    beta,
    gamma,
    accel,
    gyro,
    gravityMag,
    sampleRate,
    screenType,
    screenAngle,
    vibrationSupported,
    vibrationResult,
    needsPermission,
    permissionStatus,
    permissionError,
    sensorKeys,
    summary,
    canPass,
    orientationActive,
    motionActive,
    orientationStatus,
    motionStatus,
    statusOf,
    gravityOk,
    bubbleStyle,
    deviceStyle,
    details,
    statusLabel,
    requestPermission,
    vibrate,
    answerVibration,
    chartSeries,
    pruneHistory,
    history,
    accelHistory,
    gyroHistory,
    gravityHistory,
    CHART_WINDOW_MS,
    GRAVITY_NOMINAL,
    start,
    clamp,
  };
}

export type SensorHistory = {
  accel: ChartPoint[];
  gyro: ChartPoint[];
  gravity: ChartPoint[];
};