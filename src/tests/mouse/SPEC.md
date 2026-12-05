# Mouse Test Module

## What it measures
Mouse input: buttons (left, middle, right, back, forward), the click-interval
timeline used for double-click and chatter, wheel directions (up/down/left/right)
and deltaMode, pointer polling rate, drag, and switch chatter (double-trigger
from one physical click).

## Browser APIs (MDN-accurate)
- `MouseEvent.button` (0 left, 1 middle, 2 right, 3 back, 4 forward)
- `MouseEvent.buttons`, `MouseEvent.movementX/Y`
- `WheelEvent.deltaX`, `.deltaY`, `.deltaMode` (0 pixel, 1 line, 2 page)
- `PointerEvent` with `getCoalescedEvents()` for high-resolution pointermove samples
- `pointermove`, `pointerdown`, `pointerup`, `pointerleave` (the implementation is
  pointer-event based; `dragstart` is only suppressed, never measured)
- `contextmenu` event (suppressed in test area)
- Navigation suppression for back/forward buttons (buttons 3/4) via `preventDefault` on `mousedown`/`auxclick`

## Browser support caveats
- Back/forward buttons (3/4) are not present on all mice; the module still shows them, marks them
  optional and never counts them as missing (U1). A Skip control is offered only to silence the
  reminder.
- `getCoalescedEvents()` is Chromium-oriented; other browsers fall back to one sample per event, lowering the estimate.
- Without `getCoalescedEvents()`, `pointermove` fires about once per animation frame, so a non-coalesced estimate would read ~60-144 Hz. The estimator must be fed coalesced-event timestamps.
- Browsers coarsen `event.timeStamp` (often ~100 us in Chrome, ~5 us when cross-origin isolated), so 4000 and 8000 Hz cannot be told apart reliably; the reported nearest rate is capped at 4000 Hz.
- Wheel `deltaMode` varies by browser/OS; readout shows raw mode.
- Polling-rate estimate requires sustained movement; idle mice report nothing.
- Chatter detection threshold is heuristic (default 30 ms). Switch bounce occurs within ~5-30 ms; fast human double-clicks start around ~60-80 ms, so 30 ms separates chatter from intentional input.

## UX flow
1. On mount, attach listeners inside the test area only.
2. Buttons 0-4: press to mark tested; visual pressed state.
3. Double-click area: record the interval between two clicks.
4. Wheel area: classify up/down/left/right; show deltaMode.
5. Polling area: move mouse; show median Hz and nearest standard rate.
6. Drag area: drag to complete.
7. Chatter: detect two mousedowns within threshold; show count.
8. Pass/Fail/Skip via TestLayout.

## Pass/Fail meaning
- Pass (M1): **buttons + wheel**, and nothing else. All three must hold:
  1. the two buttons every mouse has — **left and right** — tested (`allRequired`);
  2. the wheel scrolled **up and down** (`allRequiredWheel`); a horizontal tilt is *not* required;
  3. **no chatter detected** (`chatterCount === 0`).

  Everything else is optional — still shown, measured and reported, never blocking Pass and never
  counted as missing: middle/back/forward buttons (`buttonsOptionalTested`), the horizontal wheel
  tilt (`optionalWheelTested`), the polling-rate sample (`pollingHz`, `nearestRate`,
  `pollingSamples`) and the drag (`dragOk`). The checklist and the Readings say **optional** for
  those rows rather than pending, and the pass suggestion follows this rule instead of the full
  checklist. The old `allButtons`, four-direction wheel, polling and drag gates are no longer part
  of Pass.
- Fail: chatter detected or required interaction missing.
- Skip: unsupported or user choice.

## details keys recorded
- `buttonsTested` (number) — every button pressed, optional ones included
- `buttonsTotal` (number) — buttons the browser reports as present
- `allButtonsTested` (boolean) — every present button pressed (informational only, not the gate)
- `buttonsRequired` (number) — always 2 (U1)
- `buttonsRequiredTested` (number) — how many of the required two were pressed
- `buttonsOptionalTested` (number) — middle/back/forward presses
- `allRequiredTested` (boolean) — the U1 gate
- `wheelDirectionsTested` (number)
- `wheelDeltaMode` (number)
- `pollingRateHz` (number)
- `nearestPollingRateHz` (number)
- `pollingSamples` (number)
- `chatterDetected` (boolean)
- `chatterCount` (number)
- `minClickIntervalMs` (number)
- `dragCompleted` (boolean)
- `dragDistancePx` (number)
- `backForwardSkipped` (boolean)