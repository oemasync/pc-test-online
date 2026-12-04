1|# pc-test-online

3|A browser-based hardware test suite. It runs 12 interactive checks — keyboard, mouse, touch,
4|gamepad, webcam, microphone, speakers, display, battery, system info, motion sensors and a CPU/GPU
5|benchmark — then turns the results into a health score and a shareable report. It is one static Vue
6|app: no backend, no account, no install, and nothing you test ever leaves the device.

8|[![CI](https://github.com/oemasync/pc-test-online/actions/workflows/ci.yml/badge.svg)](https://github.com/oemasync/pc-test-online/actions/workflows/ci.yml)

10|## Features

| Module            | Category      | What it checks                                                                                                                                 |
| ----------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Keyboard          | Input         | Every key registers, max simultaneous presses (rollover), recent key events                                                                    |
| Mouse             | Input         | Five buttons, double-click interval, wheel directions and `deltaMode`, polling rate, drag, switch chatter                                      |
| Touch             | Input         | Simultaneous touch/pen points, screen coverage grid with dead-zone detection, pressure/tilt/size                                               |
| Gamepad           | Input         | Connection, standard mapping, buttons, axes, stick drift, circularity, trigger range, vibration                                                |
| Webcam            | Audio & video | Camera access, live preview, negotiated resolution/frame rate, supported ranges, PNG snapshot, device switching, covered/frozen-frame warnings |
| Microphone        | Audio & video | Live level, clipping/silence, noise floor, waveform and spectrum, recording/playback, device switching, audio-processing constraints           |
| Speakers          | Audio & video | Left/right/both channel tones, frequency sweep, polarity, output-device routing                                                                |
| Display           | Display       | Dead/stuck pixels, gradient banding, backlight bleed and uniformity, sharpness, refresh rate, frame pacing, HDR and colour gamut               |
| Battery           | System        | Charge level, charging state, time to full/empty, sampled drain/charge rate                                                                    |
| System info       | System        | CPU threads, device memory, platform/architecture, GPU renderer, screen geometry, storage, network, languages, time zone                       |
| Motion sensors    | System        | Device orientation and motion, Generic Sensors, screen orientation, vibration                                                                  |
| CPU/GPU benchmark | Performance   | Single- and multi-thread CPU, memory bandwidth, GPU fill rate — all in workers, with checksum verification                                     |

27|Around the modules:

29|- **Guided full check** — one button walks every module in order and advances after each Pass/Skip.
30|- **One module order** — the rail groups modules by category (input → audio/video →
  display → system → performance) and the home grid, the header's prev/next buttons and the
  "Test N of N" counter all read that same sequence (`src/core/order.ts`), so they cannot disagree.
33|- **Health score** — 0–100 plus an A–F grade, computed from passed vs. failed (skipped and untested
  are excluded from the denominator).
35|- **Report** — per-module metrics, a downloadable self-contained HTML report, JSON export, print,
  and a share link that encodes the whole report in the URL fragment.
37|- **History** — up to 10 saved sessions in `localStorage`, with metric deltas against the previous
  one.
39|- **Offline/PWA** — a production service worker precaches the app shell, so a loaded copy keeps
  working with no network; installable via `manifest.webmanifest`.
41|- **Monochrome design** — dark by default with a light theme, EN/ES, and a `/kit` page that renders
  the design-system components.

44|## Privacy

46|Everything runs locally in the browser. There is no backend, no telemetry, no analytics and no
47|outbound request of any kind — the app never calls `fetch`, `XMLHttpRequest`, `sendBeacon` or a
48|WebSocket. Camera, microphone and sensor access is requested by the browser and stays on the device.
49|Results live in `sessionStorage`; saved history and the chosen theme/locale live in `localStorage`.
50|A share link carries the report inside the URL fragment (`/report#r=…`), so it only reaches someone
51|you hand the link to.

53|## Browser support

55|Chromium-based browsers (Chrome, Edge) are fully supported. Firefox and Safari run most modules but
56|lack some APIs:

58|- **Battery** (`navigator.getBattery`) is Chromium-only.
59|- **Speaker output-device selection** (`setSinkId`) is Chromium-only.
60|- **Generic Sensors** (accelerometer, gyroscope, magnetometer, ambient light) are Chromium-only.
61|- **Gamepad** vibration and some axes vary by browser and OS.
62|- **Fullscreen** is limited or unavailable for arbitrary elements in iOS Safari.

64|Camera, microphone, gamepad and motion sensors require a **secure context** — HTTPS, or `localhost`
65|for development. Over plain HTTP the app shows an "insecure context" notice instead of failing. A
66|module whose API or hardware is missing is greyed out with a one-click Skip, never hidden.

68|## Quick start

70|```bash
71|npm ci
72|npm run dev        # http://localhost:5173
73|```

75|Production build and local preview:

77|```bash
78|npm run build      # vue-tsc --noEmit, then vite build -> dist/
79|npm run preview    # serve dist/ at http://localhost:4173
80|```

82|Node 24 is recommended (`.nvmrc`); `engines.node >= 22`.

84|## Scripts

| Script       | Description                                                                        |
| ------------ | ---------------------------------------------------------------------------------- |
| `dev`        | Vite dev server                                                                    |
| `build`      | `vue-tsc --noEmit` then `vite build` into `dist/`                                  |
| `preview`    | Serve the production build                                                         |
| `lint`       | ESLint, zero warnings allowed                                                      |
| `format`     | Prettier write                                                                     |
| `typecheck`  | `vue-tsc --noEmit`                                                                 |
| `test`       | Vitest run                                                                         |
| `test:watch` | Vitest watch                                                                       |
| `coverage`   | Vitest with V8 coverage                                                            |
| `e2e`        | Playwright (Chromium, fake media devices)                                          |
| `icons`      | Re-render the PNG app icons from `public/favicon.svg`                              |
| `size-check` | Fail if the entry chunk or any asset exceeds its gzip budget                       |
| `csp-check`  | Build, serve `dist/` with the nginx headers, fail on CSP violations or page errors |
| `check`      | `lint` + `typecheck` + `test` + `build`                                            |

102|## Project layout

104|```
105|src/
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
116|e2e/                 # Playwright specs: most modules plus shell/report/offline/a11y/guided/kit/layout
117|scripts/             # size-check.mjs, csp-check.mjs, generate-icons.mjs
118|nginx/               # default.conf + security-headers.conf (the CSP lives here)
119|docs/                # ARCHITECTURE.md (module contract), DEPLOYMENT.md
120|```

122|## Adding a test module

124|Read the contract in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first. In short:

126|1. Create `src/tests/<id>/` with `index.ts` default-exporting a `TestModule` (`id` must equal the
   directory name), a `<Id>Test.vue` built on `TestLayout`, and `locales/en.json` +
   `locales/es.json`.
129|2. Add `logic.ts` for anything worth unit-testing, plus `__tests__/`.
130|3. Add `SPEC.md` describing what it measures, the browser APIs and the pass/fail meaning.
131|4. Add `e2e/<id>.spec.ts` using the fake media devices.

133|The registry discovers modules with `import.meta.glob('../tests/*/index.ts')` and i18n merges
134|`locales/*.json` the same way, so no shared file needs editing.

136|## Testing

138|- **Vitest** (`npm test`) on `happy-dom`; coverage thresholds are enforced for `src/core` and
  `src/lib`. `npm run coverage` writes `coverage/`.
140|- **Playwright** (`npm run e2e`) on Chromium with `--use-fake-device-for-media-stream` and
  `--use-fake-ui-for-media-stream`, so the camera and microphone modules run headlessly. The web
  server is `npm run build && npm run preview` on port 4173 (`E2E_PORT` overrides it); first run
  needs `npx playwright install --with-deps chromium`.
144|- **a11y** — `e2e/a11y.spec.ts` runs axe over every module and the shell in both light and dark.
145|- **size-check** — entry chunk ≤ 18 720 B gzip, any asset ≤ 150 kB gzip.
146|- **csp-check** — serves `dist/` with the real nginx headers and fails on any CSP violation,
  unrecognised-feature warning or page error across `/` and every `/test/<id>`.

149|CI (`.github/workflows/ci.yml`) runs lint, typecheck, coverage, build and size-check in one job and
150|the Playwright suite in another.

152|## Deployment

154|```bash
155|docker build -t pc-test-online .
156|docker run --rm -p 8080:8080 pc-test-online
157|```

159|The image is multi-stage: `node:24-alpine` builds, `nginxinc/nginx-unprivileged:alpine` serves on
160|port **8080**. `GET /healthz` returns `200 ok`. Security headers, including the CSP, live in
161|`nginx/security-headers.conf` and are included from `nginx/default.conf`; `sw.js` and
162|`manifest.webmanifest` are sent with `Cache-Control: no-cache`.

164|For Coolify use the **Dockerfile** build pack, port **8080**, health check `GET /healthz`, and no
165|environment variables. Full notes, including HSTS at the TLS-terminating proxy, are in
166|[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

168|## Contributing

170|See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

172|## License

174|[MIT](LICENSE) — Copyright (c) 2025-2026 oemasync.