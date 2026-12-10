# Vibration module

## What it measures

Whether the device's vibration motor answers a web page at all, and whether the tester can feel
distinct patterns. This is a human-in-the-loop check: the browser exposes no way to read the motor's
state back, so the verdict is the tester's confirmation.

## Browser APIs (MDN names)

- `navigator.vibrate(pattern)` -> `boolean` (Vibration API).
  - `pattern` is a single duration in ms, or a repeating `[vibrate, pause, …]` list.
- Support is derived from `'vibrate' in navigator`, never from the user agent.

## Browser-support caveats

- Chrome, Edge and Firefox on Android expose it. Chrome on Android is the reference case.
- iOS Safari has **no** Vibration API: `isSupported` is false and the module shows "iPhone browsers
  don't allow vibration" instead of an error.
- Desktop Chrome exposes `navigator.vibrate` but has no motor: the call returns `false` and nothing
  is felt. The module is phone/tablet-only (`profiles` has no `desktop` key), so this is not
  reachable from the desktop flow.
- `vibrate()` returns `false` when the call is not allowed (no user gesture, or the page is not
  visible). The UI keeps the confirm button available: a `false` return is reported as "nothing
  happened", not as a broken test.

## UX flow

1. On mount, feature-detect. Unsupported: one card, the iPhone sentence, no error.
2. Four big buttons (short, long, heartbeat, SOS). A tap plays the pattern; the button shows
   "Playing…" for the pattern's length.
3. Each played pattern offers "I felt it". Confirming counts the pattern once.
4. Two distinct confirmations enable Pass. The dock's Pass stays disabled until then.
5. Details record the confirmed pattern ids and the count, never a device identifier.

## Privacy

Nothing leaves the device. No pattern id, timing or device information is stored beyond the
in-memory result details listed above.
