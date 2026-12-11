# Location (phone + tablet)

GPS/GNSS check: does this device get a position fix, and how good is it?

## Capability

- `navigator.geolocation` present → `available`
- absent → `unsupported`, and the module is a "no location here" card

No user-agent sniffing: a phone browser that hides the API shows the unsupported card rather than a
broken test.

## Privacy (a decision, not an implementation detail)

The tester's position is identifying data. This module therefore:

- shows latitude/longitude **rounded to 3 decimals** on screen while the test runs, and never
  anywhere else;
- stores **no coordinates** in the result. `locationDetails` keeps exactly:
  - `accuracyMetres` — the accuracy of the last fix, rounded;
  - `firstFixMs` — time from the tap to the first fix;
  - `highAccuracy` — whether any fix met the target.
- does not persist altitude, speed or heading either, though they are shown live when the device is
  moving.

3 decimals is roughly 110 m at the equator, coarser than the 100 m pass target, so the screen never
shows more precision than the fix actually has. Nothing is sent anywhere: the app is static and
makes no network calls.

## Flow

1. Idle: an "Allow location" button. Nothing is requested on load.
2. Tap → `watchPosition({ enableHighAccuracy: true, timeout: 60000, maximumAge: 0 })`.
3. A dial shows the accuracy circle shrinking as fixes improve; a live readout shows accuracy and
   time to first fix, plus speed/heading when moving.
4. Pass: a fix with `accuracy <= 100 m` within 60 s of the tap.
5. Denied (`code 1`): a warning card naming the browser setting, with "Try again".
6. Unavailable (`code 2`) / no fix within 60 s: guidance to move near a window or outdoors, with
   "Try again".

The 60 s deadline is enforced by a local ticker as well as the geolocation timeout, so a browser
that never calls back still lands in a defined state.

## Profile

`profiles: { phone: 'flow', tablet: 'flow' }`, `profileOrder` 70. No `desktop` key, so the module is
hidden there.
