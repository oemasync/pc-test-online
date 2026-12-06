# pc-test-online

A browser-based hardware test suite. On a computer the main check runs 9 interactive tests —
keyboard, mouse, touch, microphone, speakers, webcam, display, battery and a CPU/GPU benchmark —
plus 3 optional extras (gamepad, system info, motion sensors) that never block the flow. On a phone
the check is the 7 that make sense there — screen, touch, microphone, speakers, camera, motion
sensors and battery — with keyboard, mouse and gamepad absent entirely; a tablet gets the phone flow
with the keyboard, mouse and gamepad as extras. It then turns the results into a health score and a
shareable report. It is one static Vue app: no backend, no account, no install, and nothing you test
ever leaves the device.

[![CI](https://github.com/oemasync/pc-test-online/actions/workflows/ci.yml/badge.svg)](https://github.com/oemasync/pc-test-online/actions/workflows/ci.yml)

## Features

| Module            | Category      | What it checks                                                                                                                                                                                         |
| ----------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Keyboard          | Input         | Every key registers, max simultaneous presses (rollover), recent key events                                                                                                                            |
| Mouse             | Input         | Left and right are required and the wheel must scroll up and down; middle/back/forward buttons, tilt, polling rate and drag are optional extras. Double-click interval, `deltaMode` and switch chatter |
| Touch             | Input         | Simultaneous touch/pen points, screen coverage grid with dead-zone detection, pressure/tilt/size                                                                                                       |
| Gamepad           | Extras        | Connection, standard mapping, buttons, axes, stick drift, circularity, trigger range, vibration                                                                                                        |
| Webcam            | Audio & video | Camera access, live preview, negotiated resolution/frame rate, supported ranges, PNG snapshot, device switching, covered/frozen-frame warnings                                                         |
| Microphone        | Audio & video | Live level, clipping/silence, noise floor, waveform and spectrum, recording/playback, device switching, audio-processing constraints                                                                   |
| Speakers          | Audio & video | Left/right/both channel tones, frequency sweep, polarity, output-device routing                                                                                                                        |
| Display           | Display       | Dead/stuck pixels, gradient banding, backlight bleed and uniformity, sharpness, refresh rate, frame pacing, HDR and colour gamut                                                                       |
| Battery           | System        | Charge level, charging state, time to full/empty, sampled drain/charge rate                                                                                                                            |
| System info       | Extras        | CPU threads, device memory, platform/architecture, GPU renderer, screen geometry, storage, network, languages, time zone                                                                               |
| Motion sensors    | Extras        | Device orientation and motion, Generic Sensors, screen orientation, vibration                                                                                                                          |
| CPU/GPU benchmark | Performance   | Single- and multi-thread CPU, memory bandwidth, GPU fill rate — all in workers, with checksum verification                                                                                             |

The **Category** column is a grouping for the rail and the home page, not a statement about the
flow: whether a module is part of the check, an optional extra, or absent is declared per device
profile (see below).

Around the modules:

- **Guided full check** — one button walks every module in order and advances after each Pass, Fail
  or Skip.
- **One module order** — the rail groups modules by category (input → audio/video → display → system
  → performance → extras) and the home grid, the header's prev/next buttons and the "Test N of N"
  counter all read that same sequence (`src/core/order.ts`), so they cannot disagree. The extras are
  optional: they are shown, measured and reported, but they are not part of the flow, the progress
  count or the health score.
- **Device profiles** — the same app runs a different check on a phone or a tablet. Each module
  declares which profiles it belongs to and whether it is part of the check or an extra
  (`src/core/SPEC-profiles.md`); the profile is detected from the user agent, the pointer and the
  screen, and can be overridden with `?device=phone|tablet|desktop` or the switch next to the hero.
  A module that does not exist in the active profile still opens from its own URL, marked as not
  part of that check.
- **Health score** — 0–100 plus an A–F grade, computed from passed vs. failed (skipped and untested
  are excluded from the denominator).
- **Report** — per-module metrics, a downloadable self-contained HTML report, JSON export, print,
  and a share link that encodes the whole report in the URL fragment.
- **History** — up to 10 saved sessions in `localStorage`, with metric deltas against the previous
  one.
- **Offline/PWA** — a production service worker precaches the app shell, so a loaded copy keeps
  working with no network; installable via `manifest.webmanifest`.
- **Monochrome design** — dark by default with a light theme, EN/ES, and a `/kit` page that renders
  the design-system components.

## Privacy

Everything runs locally in the browser. There is no backend, no telemetry, no analytics and no
outbound request of any kind — the app never calls `fetch`, `XMLHttpRequest`, `sendBeacon` or a
WebSocket. Camera, microphone and sensor access is requested by the browser and stays on the device.
Results live in `sessionStorage`; saved history and the chosen theme/locale live in `localStorage`.
A share link carries the report inside the URL fragment (`/report#r=…`), so it only reaches someone
you hand the link to.

## Browser support

Chromium-based browsers (Chrome, Edge) are fully supported. Firefox and Safari run most modules but
lack some APIs:

- **Battery** (`navigator.getBattery`) is Chromium-only.
- **Speaker output-device selection** (`setSinkId`) is Chromium-only.
- **Generic Sensors** (accelerometer, gyroscope, magnetometer, ambient light) are Chromium-only.
- **Gamepad** vibration and some axes vary by browser and OS.
- **Fullscreen** is limited or unavailable for arbitrary elements in iOS Safari.

Camera, microphone, gamepad and motion sensors require a **secure context** — HTTPS, or `localhost`
for development. Over plain HTTP the app shows an "insecure context" notice instead of failing. A
module whose API or hardware is missing is greyed out with a one-click Skip, never hidden.

## Quick start

```bash
npm ci
npm run dev        # http://localhost:5173
```

Production build and local preview:

```bash
npm run build      # vue-tsc --noEmit, then vite build -> dist/
npm run preview    # serve dist/ at http://localhost:4173
```

Node 24 is recommended (`.nvmrc`); `engines.node >= 22`.

### Testing over HTTPS (camera, mic, sensors on another device)

Camera, microphone, motion sensors, clipboard and the other secure-context APIs are only exposed on
**HTTPS** (or on `localhost`). Open the app as `http://192.168.1.68:5173` and the browser hands the
app an insecure context, so those modules can only show the "insecure context" notice — the real
test needs a self-signed certificate:

```bash
npm run cert -- 192.168.1.68        # writes .certs/dev-cert.pem + .certs/dev-key.pem
npm run dev:https                   # https://192.168.1.68:5173
npm run preview:https               # serve dist/ over https (port 4173)
```

- Pass every host or IP you want to reach the dev server by
  (`npm run cert -- 192.168.1.68 mybox.lan`); `localhost`, `127.0.0.1` and `::1` are always
  included. `--out <dir>` writes the pair elsewhere and `--force` overwrites an existing pair.
- The certificate is self-signed, so the browser shows a warning the first time — accept it once per
  device (or trust `.certs/dev-cert.pem` in the OS certificate store: on Windows _Trust Root
  Certification Authorities → Trusted Root_, on macOS add it to the System keychain and set it to
  _Always Trust_, on Linux copy it to `/usr/local/share/ca-certificates/` and run
  `update-ca-certificates`).
- To use your own certificate, point `HTTPS_CERT` and `HTTPS_KEY` at the two files
  (`HTTPS_CERT=/path/fullchain.pem HTTPS_KEY=/path/privkey.pem npm run dev`). Setting `HTTPS=1`
  without a certificate falls back to `.certs/`, and a missing pair fails with the command to run.
- `.certs/` is git-ignored: never commit a certificate or its key.

## Scripts

| Script          | Description                                                                        |
| --------------- | ---------------------------------------------------------------------------------- |
| `dev`           | Vite dev server                                                                    |
| `build`         | `vue-tsc --noEmit` then `vite build` into `dist/`                                  |
| `preview`       | Serve the production build                                                         |
| `cert`          | Generate a self-signed dev certificate into `.certs/` (`-- <lan ip>` adds SANs)    |
| `dev:https`     | Vite dev server over HTTPS using `.certs/`                                         |
| `preview:https` | Serve the production build over HTTPS using `.certs/`                              |
| `lint`          | ESLint, zero warnings allowed                                                      |
| `format`        | Prettier write                                                                     |
| `typecheck`     | `vue-tsc --noEmit`                                                                 |
| `test`          | Vitest run                                                                         |
| `test:watch`    | Vitest watch                                                                       |
| `coverage`      | Vitest with V8 coverage                                                            |
| `e2e`           | Playwright (Chromium, fake media devices)                                          |
| `icons`         | Re-render the PNG app icons from `public/favicon.svg`                              |
| `size-check`    | Fail if the entry chunk or any asset exceeds its gzip budget                       |
| `csp-check`     | Build, serve `dist/` with the nginx headers, fail on CSP violations or page errors |
| `check`         | `lint` + `typecheck` + `test` + `build`                                            |

## Project layout

```
src/
  main.ts            # bootstrap, theme before first paint, SW registration (prod only)
  App.vue            # shell: topbar, nav, counters, theme/locale
  router.ts          # /, /test/:id, /report, /kit, 404; /summary redirects to /report
  core/              # registry, results store, score, report, share, history, html report
  tests/<id>/        # one folder per module: index.ts, <Id>Test.vue, logic.ts, SPEC.md, locales/
  ui/                # TestLayout, DeviceSelect, StatusLight; ui/kit/ design system
  views/             # OverviewPage, TestPage, ReportPage, KitPage, NotFoundPage
  lib/               # getUserMedia wrapper, device lists, audio context, reduced motion
  i18n/              # shell locales; module locales merged under tests.<id>
  styles/            # tokens.css (single source of colour), base, fonts
e2e/                 # Playwright specs: most modules plus shell/report/offline/a11y/guided/kit/layout
scripts/             # size-check.mjs, csp-check.mjs, generate-icons.mjs,
                     # dev-cert.sh + httpsOptions.ts (opt-in HTTPS dev server),
                     # pagesCsp.ts (meta CSP for the opt-in Pages build)
nginx/               # default.conf + security-headers.conf (the CSP lives here)
docs/                # ARCHITECTURE.md (module contract), DEPLOYMENT.md
```

## Adding a test module

Read the contract in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first. In short:

1. Create `src/tests/<id>/` with `index.ts` default-exporting a `TestModule` (`id` must equal the
   directory name), a `<Id>Test.vue` built on `TestLayout`, and `locales/en.json` +
   `locales/es.json`.
2. Add `logic.ts` for anything worth unit-testing, plus `__tests__/`.
3. Add `SPEC.md` describing what it measures, the browser APIs and the pass/fail meaning.
4. Add `e2e/<id>.spec.ts` using the fake media devices.

The registry discovers modules with `import.meta.glob('../tests/*/index.ts')` and i18n merges
`locales/*.json` the same way, so no shared file needs editing.

## Testing

- **Vitest** (`npm test`) on `happy-dom`; coverage thresholds are enforced for `src/core` and
  `src/lib`. `npm run coverage` writes `coverage/`.
- **Playwright** (`npm run e2e`) on Chromium with `--use-fake-device-for-media-stream` and
  `--use-fake-ui-for-media-stream`, so the camera and microphone modules run headlessly. The web
  server is `npm run build && npm run preview` on port 4173 (`E2E_PORT` overrides it); first run
  needs `npx playwright install --with-deps chromium`.
- **a11y** — `e2e/a11y.spec.ts` runs axe over every module and the shell in both light and dark.
- **size-check** — entry chunk ≤ 18 720 B gzip, any asset ≤ 150 kB gzip.
- **csp-check** — serves `dist/` with the real nginx headers and fails on any CSP violation,
  unrecognised-feature warning or page error across `/` and every `/test/<id>`.

CI (`.github/workflows/ci.yml`) runs lint, typecheck, coverage, build and size-check in one job and
the Playwright suite in another.

## Deployment

```bash
docker build -t pc-test-online .
docker run --rm -p 8080:8080 pc-test-online
```

The image is multi-stage: `node:24-alpine` builds, `nginxinc/nginx-unprivileged:alpine` serves on
port **8080**. `GET /healthz` returns `200 ok`. Security headers, including the CSP, live in
`nginx/security-headers.conf` and are included from `nginx/default.conf`; `sw.js` and
`manifest.webmanifest` are sent with `Cache-Control: no-cache`.

For Coolify use the **Dockerfile** build pack, port **8080**, health check `GET /healthz`, and no
environment variables. Full notes, including HSTS at the TLS-terminating proxy, are in
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Deploying to GitHub Pages

The site is also published at **<https://oemasync.github.io/pc-test-online/>** — a _project_ site,
so it is served from the sub-path `/pc-test-online/`, not from the domain root.

Every push to `main` deploys automatically. To redeploy by hand, open the _Actions_ tab, pick
_Deploy to GitHub Pages_, and press _Run workflow_ (or
`gh workflow run pages.yml --repo oemasync/pc-test-online`).

The workflow builds with the sub-path baked in:

```bash
BASE_PATH=/pc-test-online/ npm run build
```

`BASE_PATH` is the only difference from the normal build. With it set, Vite emits every asset URL
under `/pc-test-online/`, the router and the service-worker scope use that base, the share links
keep the sub-path, and the build additionally writes:

- `dist/404.html` — a copy of `index.html`. GitHub Pages serves `404.html` for any unknown path, so
  a deep link like `/pc-test-online/test/webcam` renders the app instead of the Pages 404 page.
- `dist/.nojekyll` — stops Jekyll from skipping files and folders that start with `_`.

Two limitations are inherent to Pages, which cannot send custom HTTP headers:

- The CSP from `nginx/security-headers.conf` is injected as
  `<meta http-equiv="Content-Security-Policy" …>` into `index.html` and `404.html` instead of being
  sent as a header. A meta policy cannot carry `frame-ancestors`, `report-uri`, `report-to` or
  `sandbox`, so those four are dropped; the rest of the allowlist (`script-src 'self'`,
  `worker-src 'self' blob:`, `manifest-src 'self'`, `font-src 'self'`, …) is unchanged.
- `Permissions-Policy`, `X-Content-Type-Options`, `Referrer-Policy` and `Cross-Origin-Opener-Policy`
  are not sent at all — Pages has no way to set them.

The default build (no `BASE_PATH`) is unchanged: base `/`, the nginx/Coolify image, the CSP header
and the `:4300` preview all behave exactly as before.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) — Copyright (c) 2025-2026 oemasync.
