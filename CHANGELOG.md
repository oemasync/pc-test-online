# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [2.0.0] - 2026-11-27 — rebuild

The app was rebuilt from scratch as a fully static, client-only Vue 3.5 + TypeScript + Vite
application at the repository root. There is no server component left: the whole product is a
single-page app that runs in the browser and can be served from any static host.

### Added

- Twelve test modules: keyboard, mouse, touch, gamepad, webcam, microphone, speakers, display (dead
  pixels, banding, bleed, sharpness, refresh rate, frame pacing, HDR/gamut), battery, system info,
  motion sensors, and a CPU/GPU benchmark with checksum verification.
- Guided full check that walks every module in order and advances after each Pass/Skip.
- Health score (0–100 plus an A–F grade) computed from passed vs. failed results.
- Report page with per-module metrics, a downloadable self-contained HTML report, JSON export,
  print, and a share link that encodes the report in the URL fragment.
- Local history of up to 10 sessions with metric deltas against the previous run.
- Offline/PWA support: a hand-written service worker precaches the app shell in production, plus a
  web manifest and icons.
- New monochrome "Iris" design system (`src/ui/kit/`) with dark and light themes, EN/ES locales, and
  a `/kit` component gallery.
- Vitest unit tests, Playwright E2E with fake media devices, an axe a11y spec, a gzip size budget
  check and a CSP check that serves `dist/` with the real nginx headers.
- Docker image (multi-stage) served by nginx on port 8080 with `/healthz`; CI quality and E2E jobs,
  CodeQL and dependency review; MIT license.

### Changed

- All hardware testing runs in the browser; nothing leaves the user's device and there are no
  outbound requests of any kind.
- Camera, microphone, gamepad and sensor modules require a secure context (HTTPS or `localhost`) and
  degrade to an explicit "insecure context" notice instead of failing.

### Removed

- The Node.js/Express backend and the separate `frontend/` package.
- Telemetry and server-side test result storage.
- Legacy Cypress E2E setup.

## [1.0.0]

### Added

- Original MMIT computer testing suite.
