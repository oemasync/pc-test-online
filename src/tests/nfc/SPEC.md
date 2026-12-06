# NFC (phone + tablet)

Can this device read an NFC tag or contactless card?

## Capability

- `NDEFReader` present (Android Chrome) → `available`
- absent → `unsupported`, and the module is the "NFC is unavailable" card with the sentence "NFC can
  only be tested in Chrome on Android."

Feature detection only. A desktop Chromium window has no `NDEFReader`, so the module is hidden there
by profile and shows the unsupported card if forced.

## Flow

1. Idle: a "Scan NFC" button. Nothing is scanned on load.
2. Tap → construct `new NDEFReader()`, set `onreading` / `onreadingerror`, then
   `await reader.scan()`. The browser shows its own "hold near the phone" UI.
3. On a read: the serial is truncated to its **last 4 hex characters** for the screen, and the NDEF
   record types are listed.
4. Pass: one successful read.
5. `onreadingerror`, or a rejected `scan()` (locked screen, no NFC adapter, not a secure context): a
   warning card and "Scan again".

## Privacy

The full tag serial identifies the physical card, so it is never stored. The result keeps
`serialTail` (last 4), `recordTypes` and `reads`. Tag contents are not read at all — only the record
_types_.

## Profile

`profiles: { phone: 'flow', tablet: 'flow' }`, `profileOrder` 80. No `desktop` key, so the module is
hidden there.
