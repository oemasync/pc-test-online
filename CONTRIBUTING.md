# Contributing

## Setup

```bash
git clone https://github.com/oemasync/pc-test-online.git
cd pc-test-online
npm ci
npm run dev
```

Node 24 is recommended (see `.nvmrc`); `engines.node >= 22`.

## Running tests locally

Local runs and CI use the **same budgets**, so a green local run means the same thing as a green CI
run:

- Vitest `testTimeout` and `hookTimeout` are 20s in both places.
- Playwright's `timeout` is 90s, `expect.timeout` 15s, and the `webServer` timeout 600s, in both
  places.
- **Retries are CI-only** (2 in CI, 0 locally). A local retry hides the flake you are trying to
  reproduce.
- Workers are unchanged: 4 locally, 2 in CI.

The machine that is actually loaded is your own, which may be heavily loaded, not the GitHub runner
— that is why the budgets are generous rather than tight.

Under load, run one spec at a time and give the runner the whole box:

```bash
# one spec, one worker, no retries, generous timeout already in the config
CI= npx playwright test e2e/webcam.spec.ts --workers=1 --retries=0

# one unit test file
CI=1 npx vitest run src/views/KitPage.test.ts
```

`npm run coverage` writes its report even when a test fails (`coverage.reportOnFailure`), so the
floors in `vite.config.ts` are checked in exactly the runs where you need them.

## Formatting

Prettier owns formatting, and CI enforces it (`npm run format:check`, the **Format** step in the
Quality job). The house style is 2-space indent, no semicolons, single quotes, `printWidth` 100,
trailing commas `all`, `arrowParens` `always` — the Vue/Vite default, and the style of `src/core`,
`src/ui/shell` and `src/views`.

```bash
npm run format          # write
npm run format:check    # what CI runs
```

The repo-wide reformat is one commit, listed in `.git-blame-ignore-revs`, so it does not bury real
history:

```bash
git config blame.ignoreRevsFile .git-blame-ignore-revs
```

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
