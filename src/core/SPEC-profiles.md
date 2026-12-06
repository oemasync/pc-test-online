# Device profiles — the module contract

A **profile** is the kind of device the app is running on: `desktop`, `phone` or `tablet`. The
profile decides _which_ modules exist for this visitor and _which of those are part of the check_.
Everything else about a module is unchanged.

Detection lives in `src/core/deviceProfile.ts`; the active profile (detection plus the `?device=` /
localStorage overrides) lives in `src/ui/shell/useDeviceProfile.ts`. The rules that turn placements
into lists live in `src/core/order.ts`.

## Declaring placements

Every module's `index.ts` declares:

```ts
export default {
  id: 'torch',
  order: 65,
  category: 'av',
  profiles: { phone: 'flow', tablet: 'flow' }, // desktop: absent → hidden
  profileOrder: { phone: 65 }, // optional, overrides `order` in that profile
  // …
} satisfies TestModule
```

- `profiles` maps a profile to a **placement**: `'flow'` (part of the check) or `'extra'` (shown,
  never scored, never counted).
- A **missing key means the module does not exist in that profile**. It is not rendered in the rail
  or on the home page, and it is not in the flow.
- `category` is only a _grouping_ label for the rail and the home page (`input`, `av`, `display`,
  `system`, `performance`). It says nothing about whether a module is optional — that is `profiles`.
- `profileOrder` overrides `order` inside one profile, for a module that belongs at a different
  point in a different flow. Desktop uses plain `order`.

`src/core/order.ts` turns that into the four lists every consumer reads:

| function                       | meaning                                                               |
| ------------------------------ | --------------------------------------------------------------------- |
| `orderedFor(profile, modules)` | every module shown in `profile`, flow first then extras, each by rank |
| `flowFor(profile, modules)`    | the check: scored, counted, prev/next                                 |
| `extrasFor(profile, modules)`  | shown and reported, never scored                                      |
| `isVisible` / `isExtra`        | the per-module predicates                                             |

`groupFor(profile, modules)` is the rail/home grouping; empty groups are dropped, so a category with
nothing in it never renders an empty heading.

## The profiles today

| profile | flow                                                                              | extra                                       | hidden                   |
| ------- | --------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------ |
| desktop | keyboard, mouse, touch, microphone, speakers, webcam, display, battery, benchmark | gamepad, system, sensors                    | —                        |
| phone   | display, touch, microphone, speakers, webcam, sensors, battery                    | system, benchmark                           | keyboard, mouse, gamepad |
| tablet  | display, touch, microphone, speakers, webcam, sensors, battery                    | keyboard, mouse, gamepad, system, benchmark | —                        |

## Adding a phone-only module

A later lane splits the camera or adds torch, vibration, location or NFC. The shape is the same as
any other module — the profile map is the whole change:

```ts
profiles: { phone: 'flow', tablet: 'flow' } // 'webcam' keeps desktop
```

Two modules may share a `category` and split by profile: `webcam` declares `{ desktop: 'flow' }` and
`camera-back` declares `{ phone: 'flow', tablet: 'flow' }`. A visitor on a phone sees one camera
module, a visitor on a desktop sees the other, and no consumer needs to know.

Unsupported modules are unaffected: a module whose `isSupported` is false in the active profile
still shows as **Unavailable**, exactly as before. A missing placement hides a module; an
unsupported one is shown and marked.

## Direct links to a hidden module

`/test/keyboard` on a phone still opens the keyboard test — never a 404. It is shown like an extra:
no "Test N of N", no prev/next, a "Not part of the phone check" note and a link back to the
overview.

## The report

`ReportV2.profile` records the profile the check ran under. The score and the totals use that
profile's flow, the header names the check ("Phone check"), and a shared link carries the profile so
it renders the same way. Reports from before profiles existed have no `profile` and read as
`desktop`.
