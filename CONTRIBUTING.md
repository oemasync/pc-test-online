# Contributing

## Setup

```bash
git clone https://github.com/oemasync/pc-test-online.git
cd pc-test-online
npm ci
npm run dev
```

Node 24 is recommended (see `.nvmrc`); `engines.node >= 22`.

## Conventions

- TypeScript throughout; run `npm run typecheck` before committing.
- Lint with `npm run lint` (zero warnings), format with `npm run format`.
- Unit tests live next to the code they cover (`src/**/*.test.ts`, Vitest + happy-dom); E2E specs
  live in `e2e/`.
- Keep everything client-side: no backend, no telemetry, no network calls. `npm run csp-check` fails
  the build if a page ever tries.
- Use the design tokens in `src/styles/tokens.css` — no raw colours outside that file.
- One change at a time; verify with `npm run check` (lint, typecheck, test, build).
- Commit with Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`,
  `perf:`).

## Adding a new test module

Read the contract in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — it is the source of truth.

1. Create `src/tests/<id>/` with `index.ts` (default-exported `TestModule`; `id` must match the
   directory name), `<Id>Test.vue` built on `TestLayout`, and `locales/en.json` + `locales/es.json`.
2. Put pure logic in `logic.ts` with unit tests in `__tests__/`.
3. Write `SPEC.md`: what it measures, the browser APIs used, support caveats, UX flow, and what
   Pass/Fail/Skip mean.
4. Add `e2e/<id>.spec.ts` using the fake media devices.
5. Run `npm run check`, `npm run e2e`, and `npm run size-check`.

No shared file needs editing: `src/core/registry.ts` discovers `src/tests/*/index.ts` via
`import.meta.glob`, and `src/i18n/index.ts` merges each module's `locales/*.json` under
`tests.<id>`.

## Pull requests

- Branch from `main`, keep PRs focused.
- Ensure CI is green (quality + E2E jobs).
- Note any new browser API or capability in the module's `SPEC.md` and, if it changes what users
  see, in `CHANGELOG.md`.
