---
name: pc-test-online
description: 'Browser app for testing PC hardware'
stack: [node, vue, typescript, vite]
ports:
  port_1: 5173
deps: [node, npm]
---

# pc-test-online

Browser app for testing PC hardware. Fully static, client-side only: 12 test modules, a guided full
check, a health score, a shareable report, offline/PWA support and a monochrome design system.

## Commands

```bash
npm ci
npm run dev          # Vite dev server
npm run build        # vue-tsc --noEmit, then vite build -> dist/
npm run preview      # preview production build
npm run lint
npm run format
npm run typecheck
npm test             # Vitest
npm run test:watch
npm run coverage
npm run e2e          # Playwright (Chromium, fake media devices)
npm run size-check   # gzip budget for the entry chunk and assets
npm run csp-check    # build + serve dist/ with nginx headers, fail on CSP errors
npm run check        # lint + typecheck + test + build
```

Node: `.nvmrc` = 24, `engines.node >= 22`.

## Layout

```
src/                   # Vue 3.5 + TS app
src/core/              # registry, results store, score, report, share, history, html report
src/tests/<id>/        # test modules, auto-discovered (index.ts + <Id>Test.vue + locales/)
src/ui/                # TestLayout and friends; ui/kit/ is the design system
src/views/             # OverviewPage, TestPage, ReportPage, KitPage, NotFoundPage
e2e/                   # Playwright specs
scripts/               # size-check.mjs, csp-check.mjs, generate-icons.mjs
nginx/                 # default.conf + security-headers.conf (CSP lives here)
dist/                  # build output
docs/ARCHITECTURE.md   # module contract (foundation-owned)
```

## Contract

Test modules live in `src/tests/<id>/` and are auto-discovered. See `docs/ARCHITECTURE.md` for the
exact contract. Do not edit architecture docs from the platform lane.

## Conventions

- Everything stays in the browser: no backend, no telemetry, no network calls.
- Privacy: never add outbound requests or analytics.
- Security headers and CSP are defined in `nginx/security-headers.conf` and included from
  `nginx/default.conf`; keep them in sync with app needs.
- Colours come from `src/styles/tokens.css` only.
- Commit as `oemasync <21226554+oemasync@users.noreply.github.com>`.
