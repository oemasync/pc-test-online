# sensors module

Phone-first motion, tilt, rotation and compass test. On desktop the module is an extra: the same
component runs, but nothing in the desktop flow depends on it.

## What it measures

- Device orientation (tilt) via `DeviceOrientationEvent` (`beta`, `gamma`) — drives the ball in the
  tilt tray.
- Device motion via `DeviceMotionEvent` (`rotationRate.alpha`) — fills the gyroscope spin ring.
- Compass heading via `deviceorientation` `webkitCompassHeading` (iOS) or `alpha` (everywhere else,
  complemented into a clockwise heading).
- iOS permission flow via `DeviceOrientationEvent.requestPermission()` /
  `DeviceMotionEvent.requestPermission()` (feature-detected, called only from a tap).
- Generic Sensor API readouts where present: `Magnetometer` (µT) and `AmbientLightSensor` (lx).
  `Accelerometer` and `Gyroscope` are not constructed: the event streams already cover them.
- Screen orientation via `screen.orientation.type` / `.angle` and its `change` event.

Geolocation is intentionally NOT used.

## Browser support caveats

- `DeviceOrientationEvent`/`DeviceMotionEvent` are not available on all desktops; HTTPS (or
  localhost) required.
- API presence is not hardware presence: on desktop Chrome these events exist but never deliver real
  readings. A control is only offered once a non-null reading has arrived.
- iOS 13+ requires explicit permission via `requestPermission()`; the call must originate from a
  user gesture, so it is wired to the "Allow motion sensors" button and never made on load.
- Generic Sensor API is Chromium-only; `AmbientLightSensor` is largely deprecated and often
  unavailable. A blocked generic sensor is a missing readout, never a failure.
- `screen.orientation` may be absent (Safari desktop); a tablet that locks rotation is skipped.
- `navigator.vibrate` is not used here: vibration is its own module.

## UX flow (phone)

1. **Gate.** One big "Allow motion sensors" button. Nothing is requested on load. The listeners are
   attached on mount but stay inert until the tap on iOS.
2. **Denied.** A callout with how to re-enable and a retry. The play is never rendered behind it.
3. **Tilt tray.** A ball rolls with the tilt (`gamma` → x, `beta` → y, smoothed). Four corner
   targets and the centre light as the ball reaches them. The centre is earned by leaving it and
   returning, so it never lights for free.
4. **Spin.** `rotationRate.alpha` is integrated over elapsed time; one full turn fills the ring.
5. **Compass.** A needle and a numeric heading. Optional.
6. **Readouts.** Magnetometer and ambient light appear only where the API reports.

## Pass / Fail

- Pass: the tilt game is complete **and** the spin is complete, or whichever of those the device can
  prove (an accelerometer-only phone passes on the tray; a gyroscope-only one on the spin).
- A device that can do neither offers no verdict and is skipped.
- Compass, magnetometer and ambient light are optional readouts and never affect the verdict.
- Fail is not used: a sensor that cannot be read is not a broken device.

## details keys

- `tilt`: boolean — orientation readings arrived
- `targetsLit`: number — 0..5
- `tiltDone`: boolean
- `spin`: boolean — rotation readings arrived
- `spinDeg`: number — percent of the turn completed
- `spinDone`: boolean
- `compass`: boolean
- `heading`: number — degrees, -1 when absent
- `magnetometer`: number — µT, -1 when absent
- `ambientLux`: number — lx, -1 when absent
- `screenOrientation`: string (e.g. "portrait-primary")
- `orientationChanged`: boolean
- `permission`: "granted" | "denied" | "not-required"

## Placement

`profiles: { desktop: 'extra', phone: 'flow', tablet: 'flow' }`, `profileOrder` 50 on phone and
tablet — after the microphone (40) and speakers (45), before vibration (60).
